import { createReadinessEvaluator } from '../services/systemService.js';

export function createSystemController(checkHealth, logger) {
  const evaluator = createReadinessEvaluator(checkHealth, logger);
  return {
    getHealth(req, res) {
      const { statusCode, body } = evaluator.getLiveness();
      res.status(statusCode).json(body);
    },
    async getReady(req, res) {
      const { statusCode, body } = await evaluator.evaluateReadiness();
      res.status(statusCode).json(body);
    },
  };
}
