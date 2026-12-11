import { app } from './app';
import { env } from './config/env';
import { ensureEmailIndex } from './lib/es';
import { reconcileOnBoot } from './queue/reconcile';
import { startWorker } from './queue/worker';

ensureEmailIndex().catch((err) =>
  console.error('[server] Elasticsearch index setup warning:', err.message),
);

if (env.RUN_WORKER_IN_PROCESS) {
  (async () => {
    await reconcileOnBoot();
    startWorker();
    console.log('[api] BullMQ worker started in-process (RUN_WORKER_IN_PROCESS=true)');
  })().catch((err) => console.error('[api] Failed to start in-process worker:', err));
}

app.listen(env.PORT, () => {
  console.log(`[api] Listening on http://localhost:${env.PORT}`);
  console.log(`[api] Bull Board available at http://localhost:${env.PORT}/admin/queues`);
});
