import { Router } from 'express';
import {
  handleGetAnalyticsCategories,
  handleGetAnalyticsDaily,
  handleGetAnalyticsHotspots,
  handleGetAnalyticsPriorities,
  handleGetAnalyticsSummary,
  handleGetAnalyticsReport,
} from '../controllers/analyticsController.js';
import { requireActiveAdmin, requireAuth } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use('/analytics', requireAuth, requireActiveAdmin);

router.get('/analytics/summary', asyncHandler(handleGetAnalyticsSummary));
router.get('/analytics/report', asyncHandler(handleGetAnalyticsReport));
router.get('/analytics/daily', asyncHandler(handleGetAnalyticsDaily));
router.get('/analytics/priorities', asyncHandler(handleGetAnalyticsPriorities));
router.get('/analytics/categories', asyncHandler(handleGetAnalyticsCategories));
router.get('/analytics/hotspots', asyncHandler(handleGetAnalyticsHotspots));

export default router;
