import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { emailQueue } from '../queue/emailQueue';
import { HttpError } from '../middleware/errorHandler';
import { indexEmailsByIds } from './searchService';

export interface ScheduleInput {
  subject: string;
  body: string;
  recipients: string[];
  startTime: Date;
  delaySeconds: number;
  hourlyLimit: number;
  senderId?: string;
  idempotencyKey?: string;
}

export interface EnqueueRow {
  id: string;
  senderId: string;
  seq: number;
  scheduledAt: Date;
}

const CHUNK = 500;

/**
 * Adds BullMQ delayed jobs in chunks.
 * Safe to call repeatedly: BullMQ ignores jobs whose jobId already exists.
 */
export async function enqueueRows(rows: EnqueueRow[], hourlyLimit: number): Promise<void> {
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    await emailQueue.addBulk(
      chunk.map((r) => ({
        name: 'send',
        data: {
          emailId: r.id,
          senderId: r.senderId,
          hourlyLimit,
          seq: r.seq,
        },
        opts: {
          jobId: r.id,
          delay: Math.max(0, r.scheduledAt.getTime() - Date.now()),
        },
      })),
    );
  }
}

async function findExisting(userId: string, key: string) {
  return prisma.campaign.findUnique({
    where: { userId_idempotencyKey: { userId, idempotencyKey: key } },
  });
}

export async function scheduleCampaign(userId: string, input: ScheduleInput) {
  if (input.idempotencyKey) {
    const existing = await findExisting(userId, input.idempotencyKey);
    if (existing) {
      return { campaign: existing, duplicate: true };
    }
  }

  const allSenders = await prisma.sender.findMany({ orderBy: { createdAt: 'asc' } });
  const senders = input.senderId
    ? allSenders.filter((s) => s.id === input.senderId)
    : allSenders;

  if (senders.length === 0) {
    throw new HttpError(
      409,
      input.senderId
        ? 'Selected sender not found'
        : 'No senders configured. Run npm run seed:senders',
    );
  }

  const recipients = [...new Set(input.recipients.map((r) => r.trim().toLowerCase()))];
  const hourlyLimit = Math.min(input.hourlyLimit, env.MAX_EMAILS_PER_HOUR_PER_SENDER);
  const delayMs = input.delaySeconds * 1000;
  const startMs = input.startTime.getTime();
  const campaignId = randomUUID();

  const rows = recipients.map((toEmail, seq) => ({
    id: randomUUID(),
    campaignId,
    userId,
    senderId: senders[seq % senders.length].id,
    toEmail,
    subject: input.subject,
    body: input.body,
    seq,
    scheduledAt: new Date(startMs + seq * delayMs),
  }));

  try {
    await prisma.$transaction(
      async (tx) => {
        await tx.campaign.create({
          data: {
            id: campaignId,
            userId,
            subject: input.subject,
            body: input.body,
            startTime: input.startTime,
            delaySeconds: input.delaySeconds,
            hourlyLimit,
            total: rows.length,
            idempotencyKey: input.idempotencyKey,
          },
        });

        for (let i = 0; i < rows.length; i += CHUNK) {
          await tx.scheduledEmail.createMany({ data: rows.slice(i, i + CHUNK) });
        }
      },
      { timeout: 60_000 },
    );
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002' &&
      input.idempotencyKey
    ) {
      const existing = await findExisting(userId, input.idempotencyKey);
      if (existing) return { campaign: existing, duplicate: true };
    }
    throw err;
  }

  await enqueueRows(rows, hourlyLimit);
  await indexEmailsByIds(rows.map((r) => r.id));

  const campaign = await prisma.campaign.findUniqueOrThrow({ where: { id: campaignId } });
  return { campaign, duplicate: false };
}
