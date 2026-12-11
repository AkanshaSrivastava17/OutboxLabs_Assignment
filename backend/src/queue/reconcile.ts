import { prisma } from '../lib/prisma';
import { enqueueRows } from '../services/scheduleService';
import { LEASE_MS } from './processor';

const PAGE = 500;

/**
 * Runs once when the worker boots (no cron or periodic timer).
 * 1. Frees stale PROCESSING rows whose lease expired after a worker crash.
 * 2. Ensures every SCHEDULED row in Postgres has a corresponding BullMQ delayed job.
 */
export async function reconcileOnBoot(): Promise<void> {
  const freed = await prisma.scheduledEmail.updateMany({
    where: {
      status: 'PROCESSING',
      processingStartedAt: { lt: new Date(Date.now() - LEASE_MS) },
    },
    data: { status: 'SCHEDULED' },
  });

  let cursor: string | undefined;
  let checked = 0;

  for (;;) {
    const rows = await prisma.scheduledEmail.findMany({
      where: { status: 'SCHEDULED' },
      orderBy: { id: 'asc' },
      take: PAGE,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      select: {
        id: true,
        senderId: true,
        seq: true,
        scheduledAt: true,
        campaign: { select: { hourlyLimit: true } },
      },
    });

    if (rows.length === 0) break;
    cursor = rows[rows.length - 1].id;
    checked += rows.length;

    const byLimit = new Map<number, typeof rows>();
    for (const r of rows) {
      const group = byLimit.get(r.campaign.hourlyLimit) ?? [];
      group.push(r);
      byLimit.set(r.campaign.hourlyLimit, group);
    }

    for (const [limit, group] of byLimit) {
      await enqueueRows(group, limit);
    }
  }

  console.log(
    `[reconcile] Freed ${freed.count} stale PROCESSING rows; verified ${checked} SCHEDULED rows in queue`,
  );
}
