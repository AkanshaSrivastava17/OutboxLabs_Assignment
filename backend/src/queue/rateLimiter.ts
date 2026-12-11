import { redis } from '../lib/redis';
import { env } from '../config/env';

const HOUR_MS = 3_600_000;

export const hourWindow = (ts: number) => Math.floor(ts / HOUR_MS);
export const nextWindowStart = (ts: number) => (hourWindow(ts) + 1) * HOUR_MS;
const hourKey = (senderId: string, ts: number) => `rl:${senderId}:${hourWindow(ts)}`;

interface RateCommands {
  reserveSlot(key: string, limit: number, ttlSeconds: number): Promise<[number, number]>;
}

redis.defineCommand('reserveSlot', {
  numberOfKeys: 1,
  lua: `
    local current = tonumber(redis.call('GET', KEYS[1]) or '0')
    local limit = tonumber(ARGV[1])
    if current >= limit then return {0, current} end
    current = redis.call('INCR', KEYS[1])
    if current == 1 then redis.call('EXPIRE', KEYS[1], tonumber(ARGV[2])) end
    return {1, current}
  `,
});

export async function reserveSlot(senderId: string, now: number, limit: number) {
  const key = hourKey(senderId, now);
  const [ok, count] = await (redis as unknown as RateCommands).reserveSlot(key, limit, 2 * 3600);
  return { ok: ok === 1, count, key };
}

export async function isExhausted(senderId: string, now: number, limit: number): Promise<boolean> {
  const val = await redis.get(hourKey(senderId, now));
  return Number(val ?? 0) >= limit;
}

export async function releaseSlot(key: string): Promise<void> {
  if ((await redis.decr(key)) < 0) {
    await redis.set(key, 0, 'KEEPTTL');
  }
}

/**
 * Per-sender spacing lock.
 * Returns 0 when this job may send now, otherwise milliseconds to wait before retrying.
 */
export async function acquireGap(senderId: string): Promise<number> {
  if (env.MIN_DELAY_BETWEEN_SENDS_MS === 0) return 0;
  const key = `gap:${senderId}`;
  const ok = await redis.set(key, '1', 'PX', env.MIN_DELAY_BETWEEN_SENDS_MS, 'NX');
  if (ok) return 0;
  return Math.max(await redis.pttl(key), 50);
}
