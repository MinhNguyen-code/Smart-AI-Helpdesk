import { checkDatabaseHealth } from '../db/index.js';

export function createReadinessEvaluator(checkHealth = checkDatabaseHealth, logger = console) {
  let lastReady;
  const recordState = (ready, health = {}) => {
    if (!ready && lastReady !== false) {
      const code = /^[A-Z0-9_]{1,64}$/.test(health.code || '') ? health.code : 'UNAVAILABLE';
      logger.warn(
        JSON.stringify({
          event: 'readiness_failed',
          connected: health.connected === true,
          targetVerified: health.isTargetVerified === true,
          code,
        })
      );
    } else if (ready && lastReady === false) {
      logger.info(JSON.stringify({ event: 'readiness_recovered' }));
    }
    lastReady = ready;
  };

  return {
    getLiveness() {
      return { statusCode: 200, body: { status: 'UP' } };
    },
    async evaluateReadiness() {
      try {
        const health = await checkHealth();
        const ready =
          health.connected === true && health.isTargetVerified === true && health.routingReady !== false;
        recordState(ready, health);
        return {
          statusCode: ready ? 200 : 503,
          body: { status: ready ? 'READY' : 'NOT_READY' },
        };
      } catch (error) {
        recordState(false, { code: error?.code });
        return {
          statusCode: 503,
          body: { status: 'NOT_READY' },
        };
      }
    },
  };
}
