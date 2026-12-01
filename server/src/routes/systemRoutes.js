import { Router } from 'express';
import { createSystemController } from '../controllers/systemController.js';
import { checkDatabaseHealth } from '../db/index.js';

export function createSystemRouter(checkHealth = checkDatabaseHealth, logger = console) {
  const router = Router();
  const controller = createSystemController(checkHealth, logger);

  // Public probes disclose only status, while readiness still checks real MySQL.
  router.get('/health', controller.getHealth);
  router.get('/ready', controller.getReady);

  return router;
}

export default createSystemRouter();
