import { pathToFileURL } from 'node:url';
import { db } from '../db/index.js';
import { runSlaCheck } from '../services/slaService.js';

export { runSlaCheck };

export function startSlaWorker({ check = runSlaCheck, logger = console } = {}) {
  let stopped = false;
  let cursor = 0;
  let retryDelay = 1000;
  let timer;
  let active;

  async function tick() {
    let delay;
    try {
      const result = await check(db, cursor);
      cursor = result.cursor;
      retryDelay = 1000;
      delay = cursor ? 1000 : 60000;
      logger.log(JSON.stringify({ event: 'sla_check', ...result }));
    } catch (error) {
      delay = retryDelay;
      retryDelay = Math.min(retryDelay * 2, 60000);
      logger.error(
        JSON.stringify({
          event: 'sla_check_failed',
          code: error.code || 'WORKER_FAILURE',
          retryInMs: delay,
        })
      );
    }
    if (!stopped) timer = setTimeout(launch, delay);
  }

  function launch() {
    active = tick();
  }

  launch();
  return {
    async stop() {
      stopped = true;
      clearTimeout(timer);
      await active;
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const worker = startSlaWorker();
  let stopping = false;
  async function shutdown() {
    if (stopping) return;
    stopping = true;
    const timeout = setTimeout(() => {
      console.error('SLA worker shutdown timed out.');
      process.exit(1);
    }, 10000);
    try {
      await worker.stop();
      await db.destroy();
    } catch (error) {
      console.error('SLA worker shutdown failed:', error.code || 'WORKER_FAILURE');
      process.exitCode = 1;
    } finally {
      clearTimeout(timeout);
    }
  }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
