import { Queue } from 'bullmq';
import { env } from '../config/env';
import { createBullConnection } from '../lib/redis';

export const EMAIL_QUEUE = 'email-send';

export interface EmailJobData {
  emailId: string;
  senderId: string;
  hourlyLimit: number;
  seq: number;
}

export const emailQueue = new Queue<EmailJobData>(EMAIL_QUEUE, {
  connection: createBullConnection(),
  defaultJobOptions: {
    attempts: env.JOB_MAX_ATTEMPTS,
    backoff: {
      type: 'exponential',
      delay: env.JOB_BACKOFF_DELAY_MS,
    },
    removeOnComplete: { age: 7 * 24 * 3600 },
    removeOnFail: { age: 14 * 24 * 3600 },
  },
});
