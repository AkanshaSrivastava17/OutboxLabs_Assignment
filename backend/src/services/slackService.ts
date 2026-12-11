import { createHmac, timingSafeEqual } from 'crypto';
import { prisma } from '../lib/prisma';
import { redis } from '../lib/redis';
import { env } from '../config/env';
import { hourWindow } from '../queue/rateLimiter';
import { HttpError } from '../middleware/errorHandler';

export interface RateLimitNotice {
  userId: string;
  senderId: string;
  senderEmail: string;
  limit: number;
  resumeAt: Date;
}

const sign = (payload: string) =>
  createHmac('sha256', env.SESSION_SECRET).update(payload).digest('base64url');

function createState(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, exp: Date.now() + 10 * 60 * 1000 }),
  ).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function readState(state: string): string | null {
  const [payload, sig] = state.split('.');
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (
    sig.length !== expected.length ||
    !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
  ) {
    return null;
  }
  try {
    const { uid, exp } = JSON.parse(
      Buffer.from(payload, 'base64url').toString(),
    ) as { uid: string; exp: number };
    return exp > Date.now() ? uid : null;
  } catch {
    return null;
  }
}

export function buildAuthorizeUrl(userId: string): string {
  if (!env.SLACK_CLIENT_ID || !env.SLACK_REDIRECT_URL) {
    throw new HttpError(
      503,
      'Slack OAuth is not configured on the server (set SLACK_CLIENT_ID, SLACK_CLIENT_SECRET, SLACK_REDIRECT_URL)',
    );
  }
  const params = new URLSearchParams({
    client_id: env.SLACK_CLIENT_ID,
    scope: 'incoming-webhook',
    redirect_uri: env.SLACK_REDIRECT_URL,
    state: createState(userId),
  });
  return `https://slack.com/oauth/v2/authorize?${params.toString()}`;
}

export async function completeOAuth(code: string, userId: string): Promise<void> {
  const res = await fetch('https://slack.com/api/oauth.v2.access', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.SLACK_CLIENT_ID,
      client_secret: env.SLACK_CLIENT_SECRET,
      code,
      redirect_uri: env.SLACK_REDIRECT_URL,
    }),
  });

  const data = (await res.json()) as {
    ok: boolean;
    error?: string;
    team?: { name?: string };
    incoming_webhook?: { url: string; channel?: string };
  };

  if (!data.ok || !data.incoming_webhook?.url) {
    throw new Error(`Slack OAuth failed: ${data.error ?? 'no webhook returned'}`);
  }

  const fields = {
    webhookUrl: data.incoming_webhook.url,
    channel: data.incoming_webhook.channel ?? null,
    teamName: data.team?.name ?? null,
  };

  await prisma.slackConnection.upsert({
    where: { userId },
    update: fields,
    create: { userId, ...fields },
  });
}

export async function postToSlack(userId: string, text: string): Promise<boolean> {
  const conn = await prisma.slackConnection.findUnique({ where: { userId } });
  if (!conn) return false;

  const res = await fetch(conn.webhookUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(5000),
  });

  if ([403, 404, 410].includes(res.status)) {
    await prisma.slackConnection.deleteMany({ where: { userId } });
    return false;
  }

  return res.ok;
}

export async function notifyRateLimit(n: RateLimitNotice): Promise<void> {
  const connected = await prisma.slackConnection.findUnique({
    where: { userId: n.userId },
    select: { id: true },
  });
  if (!connected) return; // Slack not connected: skip silently, no crash

  const key = `slack:notified:${n.userId}:${n.senderId}:${hourWindow(Date.now())}`;
  const acquired = await redis.set(key, '1', 'EX', 7200, 'NX');
  if (!acquired) return; // Already notified for this sender in this UTC hour

  const ok = await postToSlack(
    n.userId,
    `:warning: *Rate Limit Reached* for sender \`${n.senderEmail}\` (${n.limit} emails/hour). Remaining scheduled emails have been automatically deferred and will resume at ${n.resumeAt.toISOString()}.`,
  );

  if (!ok) {
    await redis.del(key);
  }
}
