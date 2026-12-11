import 'dotenv/config';
import { z } from 'zod';

const cleanUrl = z
  .string()
  .trim()
  .url()
  .transform((u) => u.replace(/\/+$/, ''));

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  FRONTEND_URL: cleanUrl,
  BACKEND_URL: cleanUrl,
  DATABASE_URL: z.string().trim().min(1),
  REDIS_URL: z.string().trim().min(1),
  ELASTICSEARCH_URL: cleanUrl,
  ELASTICSEARCH_API_KEY: z.string().trim().default(''),
  RUN_WORKER_IN_PROCESS: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  SESSION_SECRET: z.string().trim().min(16, 'SESSION_SECRET must be at least 16 characters'),
  GOOGLE_CLIENT_ID: z.string().trim().min(1, 'GOOGLE_CLIENT_ID is required'),
  GOOGLE_CLIENT_SECRET: z.string().trim().min(1, 'GOOGLE_CLIENT_SECRET is required'),
  GOOGLE_CALLBACK_URL: cleanUrl,
  SLACK_CLIENT_ID: z.string().trim().default(''),
  SLACK_CLIENT_SECRET: z.string().trim().default(''),
  SLACK_REDIRECT_URL: z.string().trim().default(''),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).default(5),
  MIN_DELAY_BETWEEN_SENDS_MS: z.coerce.number().int().min(0).default(2000),
  MAX_EMAILS_PER_HOUR_PER_SENDER: z.coerce.number().int().min(1).default(200),
  JOB_MAX_ATTEMPTS: z.coerce.number().int().min(1).default(3),
  JOB_BACKOFF_DELAY_MS: z.coerce.number().int().min(100).default(5000),
  JOB_LEASE_MS: z.coerce.number().int().min(10000).default(120000),
  SMTP_DRY_RUN: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  BULL_BOARD_USER: z.string().min(1).default('admin'),
  BULL_BOARD_PASSWORD: z.string().min(1, 'BULL_BOARD_PASSWORD is required'),
});

export const env = schema.parse(process.env);
