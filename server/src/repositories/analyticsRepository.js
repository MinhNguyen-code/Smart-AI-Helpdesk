import { db } from '../db/index.js';

function ticketsInDateRange(start, endExclusive, client = db) {
  return client('tickets')
    .where('tickets.created_at', '>=', `${start} 00:00:00`)
    .where('tickets.created_at', '<', `${endExclusive} 00:00:00`);
}

export function getAnalyticsSummaryRow({ start, endExclusive }, client = db) {
  return ticketsInDateRange(start, endExclusive, client)
    .select(
      client.raw(`COUNT(*) AS total,
    AVG(CASE WHEN acknowledged_at IS NOT NULL THEN TIMESTAMPDIFF(SECOND, created_at, acknowledged_at) END) AS mtta_seconds,
    AVG(CASE WHEN first_response_at IS NOT NULL THEN TIMESTAMPDIFF(SECOND, created_at, first_response_at) END) AS first_response_seconds,
    AVG(CASE WHEN resolved_at IS NOT NULL THEN TIMESTAMPDIFF(SECOND, created_at, resolved_at) END) AS mttr_seconds,
    SUM(CASE WHEN status IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS sla_evaluated,
    SUM(CASE WHEN status IN ('RESOLVED', 'CLOSED') AND first_response_at IS NOT NULL
      AND first_response_at <= response_deadline_at AND resolved_at <= resolution_deadline_at
      THEN 1 ELSE 0 END) AS sla_compliant,
    SUM(CASE WHEN status IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS resolved_count,
    SUM(CASE WHEN status IN ('OPEN', 'IN_PROGRESS', 'PENDING_USER') THEN 1 ELSE 0 END) AS open_backlog_count,
    SUM(CASE WHEN (status IN ('RESOLVED', 'CLOSED') AND (first_response_at IS NULL OR first_response_at > response_deadline_at OR resolved_at > resolution_deadline_at))
      OR (status IN ('OPEN', 'IN_PROGRESS') AND NOW() > resolution_deadline_at)
      THEN 1 ELSE 0 END) AS sla_breached_count,
    AVG(CASE WHEN sla_paused_seconds > 0 THEN sla_paused_seconds END) AS avg_sla_paused_seconds`)
    )
    .first();
}

export function getAnalyticsDailyRows({ start, endExclusive }, client = db) {
  return ticketsInDateRange(start, endExclusive, client)
    .select(client.raw('DATE(created_at) AS day'))
    .count('* as count')
    .groupByRaw('DATE(created_at)')
    .orderBy('day');
}

export function getAnalyticsPriorityRows({ start, endExclusive }, client = db) {
  return ticketsInDateRange(start, endExclusive, client)
    .select('priority')
    .count('* as count')
    .groupBy('priority')
    .orderBy('priority');
}

export function getAnalyticsCategoryRows({ start, endExclusive }, client = db) {
  return ticketsInDateRange(start, endExclusive, client)
    .leftJoin('categories', 'categories.id', 'tickets.category_id')
    .select('tickets.category_id', 'categories.name')
    .count('* as count')
    .groupBy('tickets.category_id', 'categories.name')
    .orderBy('count', 'desc');
}

export function getRecentTicketsForHotspotDetection(sinceDate, client = db) {
  return client('tickets')
    .leftJoin('categories', 'categories.id', 'tickets.category_id')
    .leftJoin('support_units', 'support_units.id', 'tickets.owner_unit_id')
    .where('tickets.created_at', '>=', sinceDate)
    .select(
      'tickets.id',
      'tickets.ticket_code',
      'tickets.title',
      'tickets.reporter_id',
      'tickets.category_id',
      'categories.name as category_name',
      'tickets.owner_unit_id',
      'support_units.code as unit_code',
      'support_units.name as unit_name',
      'tickets.priority',
      'tickets.status',
      'tickets.created_at'
    )
    .orderBy('tickets.id', 'desc')
    .limit(1000);
}
