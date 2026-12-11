import { startWorker } from './queue/worker';
import { reconcileOnBoot } from './queue/reconcile';
import { ensureEmailIndex } from './lib/es';
import { prisma } from './lib/prisma';

const workerPromise = (async () => {
  await ensureEmailIndex().catch((err) =>
    console.error('[worker] Elasticsearch index setup warning:', err.message),
  );
  await reconcileOnBoot();
  const worker = startWorker();
  console.log('[worker] BullMQ email worker started');
  return worker;
})();

async function shutdown(signal: string) {
  console.log(`[worker] ${signal} received, closing gracefully...`);
  const worker = await workerPromise;
  await worker.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
