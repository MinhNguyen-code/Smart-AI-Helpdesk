import { db } from '../db/index.js';
import { detectOutageHotspots } from '../policies/outageDetectorPolicy.js';
import {
  getAnalyticsCategoryRows,
  getAnalyticsDailyRows,
  getAnalyticsPriorityRows,
  getAnalyticsSummaryRow,
  getRecentTicketsForHotspotDetection,
} from '../repositories/analyticsRepository.js';

export async function getAnalyticsSummary(dateRange, database = db) {
  const row = await getAnalyticsSummaryRow(dateRange, database);
  const total = Number(row.total);
  const evaluated = Number(row.sla_evaluated || 0);
  const compliant = Number(row.sla_compliant || 0);
  const resolvedCount = Number(row.resolved_count || 0);
  return {
    total,
    mttaSeconds: row.mtta_seconds === null ? null : Number(row.mtta_seconds),
    firstResponseSeconds: row.first_response_seconds === null ? null : Number(row.first_response_seconds),
    mttrSeconds: row.mttr_seconds === null ? null : Number(row.mttr_seconds),
    slaEvaluated: evaluated,
    slaCompliant: compliant,
    slaCompliancePercent: evaluated ? Math.round((compliant / evaluated) * 10000) / 100 : null,
    resolvedCount,
    openBacklogCount: Number(row.open_backlog_count || 0),
    slaBreachedCount: Number(row.sla_breached_count || 0),
    avgSlaPausedSeconds: row.avg_sla_paused_seconds === null || row.avg_sla_paused_seconds === undefined
      ? null
      : Number(row.avg_sla_paused_seconds),
    resolutionRatePercent: total ? Math.round((resolvedCount / total) * 10000) / 100 : null,
  };
}

export async function getAnalyticsDaily(dateRange, database = db) {
  const rows = await getAnalyticsDailyRows(dateRange, database);
  return rows.map(row => ({
    day: row.day instanceof Date ? row.day.toISOString().slice(0, 10) : String(row.day).slice(0, 10),
    count: Number(row.count),
  }));
}

export async function getAnalyticsPriorities(dateRange, database = db) {
  const rows = await getAnalyticsPriorityRows(dateRange, database);
  const total = rows.reduce((sum, row) => sum + Number(row.count), 0);
  return rows.map(row => ({
    priority: row.priority,
    count: Number(row.count),
    percent: Math.round((Number(row.count) / total) * 10000) / 100,
  }));
}

export async function getAnalyticsCategories(dateRange, database = db) {
  const rows = await getAnalyticsCategoryRows(dateRange, database);
  const total = rows.reduce((sum, row) => sum + Number(row.count), 0);
  return rows.map(row => ({
    category_id: row.category_id,
    name: row.name || 'Chưa phân loại',
    count: Number(row.count),
    percent: Math.round((Number(row.count) / total) * 10000) / 100,
  }));
}

export async function getAnalyticsHotspots(
  { windowMinutes = 60, minTicketCount = 3 },
  now = new Date(),
  database = db
) {
  const sinceDate = new Date(now.getTime() - windowMinutes * 60000);
  const recentTickets = await getRecentTicketsForHotspotDetection(sinceDate, database);
  return detectOutageHotspots(recentTickets, { windowMinutes, minTicketCount, now });
}
