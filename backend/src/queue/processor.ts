import { DelayedError, Job, UnrecoverableError } from 'bullmq';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { sendMail } from '../services/mailer';
import { notifyRateLimit } from '../services/slackService';
import { indexEmail } from '../services/searchService';
import { EmailJobData } from './emailQueue';
import {
  acquireGap,
  isExhausted,
  nextWindowStart,
  releaseSlot,
  reserveSlot,
} from './rateLimiter';

export const LEASE_MS = env.JOB_LEASE_MS;

async function deferJob(job: Job, token: string | undefined, until: number): Promise<never> {
  await job.moveToDelayed(until, token);
  throw new DelayedError();
}

async function deferToNextWindow(
  job: Job<EmailJobData>,
  token: string | undefined,
  email: { id: string; userId: string; senderId: string; sender: { email: string } },
  limit: number,
): Promise<never> {
  const next = nextWindowStart(Date.now()) + job.data.seq;
  await prisma.scheduledEmail.update({
    where: { id: email.id },
    data: {
      scheduledAt: new Date(next),
      rateLimitHits: { increment: 1 },
    },
  });
  await indexEmail(email.id);

  await notifyRateLimit({
    userId: email.userId,
    senderId: email.senderId,
    senderEmail: email.sender.email,
    limit,
    resumeAt: new Date(next),
  }).catch((err) =>
    console.error('[slack] notify failed:', err instanceof Error ? err.message : err),
  );

  return deferJob(job, token, next);
}

export async function processEmailJob(job: Job<EmailJobData>, token?: string) {
  const { emailId, hourlyLimit } = job.data;
  const effectiveLimit = Math.min(hourlyLimit, env.MAX_EMAILS_PER_HOUR_PER_SENDER);

  const email = await prisma.scheduledEmail.findUnique({
    where: { id: emailId },
    include: { sender: true },
  });

  if (!email) return { skipped: 'missing' };
  if (email.status === 'SENT' || email.status === 'FAILED') {
    return { skipped: email.status };
  }

  const now = Date.now();

  // 1. Cheap pre-check: sender already exhausted this UTC hour
  if (await isExhausted(email.senderId, now, effectiveLimit)) {
    return deferToNextWindow(job, token, email, effectiveLimit);
  }

  // 2. Minimum delay between sends for this sender
  const wait = await acquireGap(email.senderId);
  if (wait > 0) {
    return deferJob(job, token, now + wait + Math.floor(Math.random() * 250));
  }

  // 3. Atomic hourly slot reservation via Redis Lua script
  const slot = await reserveSlot(email.senderId, now, effectiveLimit);
  if (!slot.ok) {
    return deferToNextWindow(job, token, email, effectiveLimit);
  }

  // 4. Conditional DB claim with lease (protects against duplicate sends & crashed workers)
  const claimed = await prisma.scheduledEmail.updateMany({
    where: {
      id: emailId,
      OR: [
        { status: 'SCHEDULED' },
        { status: 'PROCESSING', processingStartedAt: { lt: new Date(now - LEASE_MS) } },
      ],
    },
    data: {
      status: 'PROCESSING',
      processingStartedAt: new Date(),
      attempts: { increment: 1 },
    },
  });

  if (claimed.count === 0) {
    await releaseSlot(slot.key);
    const current = await prisma.scheduledEmail.findUnique({
      where: { id: emailId },
      select: { status: true, processingStartedAt: true },
    });
    if (current?.status === 'PROCESSING' && current.processingStartedAt) {
      return deferJob(job, token, current.processingStartedAt.getTime() + LEASE_MS + 1000);
    }
    return { skipped: 'already handled' };
  }

  // 5. Send via Ethereal SMTP
  try {
    const result = await sendMail(email.sender, {
      to: email.toEmail,
      subject: email.subject,
      body: email.body,
      emailId: email.id,
    });

    await prisma.scheduledEmail.update({
      where: { id: email.id },
      data: {
        status: 'SENT',
        sentAt: new Date(),
        messageId: result.messageId,
        previewUrl: result.previewUrl,
        lastError: null,
      },
    });
    await indexEmail(email.id);
    return { sent: true, messageId: result.messageId };
  } catch (err) {
    await releaseSlot(slot.key);
    const message = err instanceof Error ? err.message : String(err);
    const code = (err as { responseCode?: number }).responseCode;
    const permanent = typeof code === 'number' && code >= 500;
    const finalAttempt = permanent || job.attemptsMade + 1 >= (job.opts.attempts ?? 1);

    await prisma.scheduledEmail.update({
      where: { id: email.id },
      data: {
        status: finalAttempt ? 'FAILED' : 'SCHEDULED',
        lastError: message.slice(0, 500),
      },
    });
    await indexEmail(email.id);

    if (permanent) throw new UnrecoverableError(message);
    throw err;
  }
}
