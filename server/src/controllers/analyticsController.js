import {
  getAnalyticsCategories,
  getAnalyticsDaily,
  getAnalyticsHotspots,
  getAnalyticsPriorities,
  getAnalyticsSummary,
  getAnalyticsReport,
} from '../services/analyticsService.js';
import {
  validateAnalyticsDateRange,
  validateHotspotQuery,
} from '../validators/analyticsValidator.js';

export async function handleGetAnalyticsSummary(req, res) {
  const dateRange = validateAnalyticsDateRange(req.query);
  res.json(await getAnalyticsSummary(dateRange));
}

export async function handleGetAnalyticsReport(req,res){const range=validateAnalyticsDateRange(req.query);res.json(await getAnalyticsReport(req.user,range));}

export async function handleGetAnalyticsDaily(req, res) {
  const dateRange = validateAnalyticsDateRange(req.query);
  res.json(await getAnalyticsDaily(dateRange));
}

export async function handleGetAnalyticsPriorities(req, res) {
  const dateRange = validateAnalyticsDateRange(req.query);
  res.json(await getAnalyticsPriorities(dateRange));
}

export async function handleGetAnalyticsCategories(req, res) {
  const dateRange = validateAnalyticsDateRange(req.query);
  res.json(await getAnalyticsCategories(dateRange));
}

export async function handleGetAnalyticsHotspots(req, res) {
  const options = validateHotspotQuery(req.query);
  res.json(await getAnalyticsHotspots(options));
}
