import { Worker } from 'bullmq';
import { env } from '../config/env';
import { createBullConnection } from '../lib/redis';
import { EMAIL_QUEUE, EmailJobData } from './emailQueue';
import { processEmailJob } from './processor';

export function startWorker() {
  const worker = new Worker<EmailJobData>(EMAIL_QUEUE, processEmailJob, {
    connection: createBullConnection(),
    concurrency: env.WORKER_CONCURRENCY,
  });

  worker.on('completed', (job) => console.log(`[worker] completed job ${job.id}`));
  worker.on('failed', (job, err) =>
    console.error(`[worker] failed job ${job?.id}: ${err.message}`),
  );
  worker.on('error', (err) => console.error(`[worker] error: ${err.message}`));

  return worker;
}
