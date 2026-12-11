import IORedis from 'ioredis';
import { env } from '../config/env';

/** Shared Redis client for rate-limit counters, spacing locks, Slack dedupe, and sessions. */
export const redis = new IORedis(env.REDIS_URL);

/** Dedicated blocking-safe Redis connection factory required by BullMQ Queue and Worker. */
export const createBullConnection = () =>
  new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });
