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
    SUM(CASE WHEN status IN ('RESOLVED', 'CLOSED') AND response_deadline_at IS NOT NULL AND resolution_deadline_at IS NOT NULL THEN 1 ELSE 0 END) AS sla_evaluated,
    SUM(CASE WHEN status IN ('RESOLVED', 'CLOSED') AND response_deadline_at IS NOT NULL AND resolution_deadline_at IS NOT NULL AND first_response_at IS NOT NULL
      AND first_response_at <= response_deadline_at AND resolved_at <= resolution_deadline_at
      THEN 1 ELSE 0 END) AS sla_compliant,
    SUM(CASE WHEN status IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS resolved_count,
    SUM(CASE WHEN status IN ('OPEN', 'IN_PROGRESS', 'PENDING_USER') THEN 1 ELSE 0 END) AS open_backlog_count,
    SUM(CASE WHEN (response_deadline_at IS NOT NULL AND ((first_response_at IS NOT NULL AND first_response_at > response_deadline_at) OR (first_response_at IS NULL AND UTC_TIMESTAMP() > response_deadline_at)))
      OR (resolution_deadline_at IS NOT NULL AND ((resolved_at IS NOT NULL AND resolved_at > resolution_deadline_at) OR (resolved_at IS NULL AND status IN ('OPEN','IN_PROGRESS') AND UTC_TIMESTAMP() > resolution_deadline_at)))
      THEN 1 ELSE 0 END) AS sla_breached_count,
    SUM(CASE WHEN ticket_kind = 'INCIDENT' THEN 1 ELSE 0 END) AS incident_total,
    SUM(CASE WHEN ticket_kind = 'INCIDENT' AND status = 'OPEN' THEN 1 ELSE 0 END) AS incident_open_count,
    SUM(CASE WHEN ticket_kind = 'INCIDENT' AND status IN ('IN_PROGRESS','PENDING_USER') THEN 1 ELSE 0 END) AS incident_in_progress_count,
    SUM(CASE WHEN ticket_kind = 'INCIDENT' AND status IN ('RESOLVED','CLOSED') THEN 1 ELSE 0 END) AS incident_resolved_count,
    AVG(CASE WHEN ticket_kind = 'INCIDENT' AND resolved_at IS NOT NULL AND resolved_at >= created_at THEN TIMESTAMPDIFF(SECOND,created_at,resolved_at) END) AS incident_mttr_seconds,
    SUM(CASE WHEN ticket_kind = 'INCIDENT' AND resolved_at IS NOT NULL AND resolved_at >= created_at THEN 1 ELSE 0 END) AS incident_mttr_count,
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
    .where('tickets.ticket_kind','INCIDENT')
    .leftJoin('categories', 'categories.id', 'tickets.category_id')
    .select('tickets.category_id', 'categories.name')
    .count('* as count')
    .groupBy('tickets.category_id', 'categories.name')
    .orderBy('count', 'desc');
}

export function getAnalyticsReopenRow({start,endExclusive},client=db){
  return client('ticket_history as history').where('history.event_type','REOPENED').where('history.created_at','>=',`${start} 00:00:00`).where('history.created_at','<',`${endExclusive} 00:00:00`).select(client.raw('COUNT(*) AS reopen_events,COUNT(DISTINCT history.ticket_id) AS reopened_tickets')).first();
}

export function getIncidentRecurrenceRows({start,endExclusive},{previousStart,previousEndExclusive},client=db){
  const cohort=(from,to)=>client('tickets as t').leftJoin('categories as c','c.id','t.category_id').leftJoin('support_units as u','u.id','t.owner_unit_id').where('t.ticket_kind','INCIDENT').where('t.created_at','>=',`${from} 00:00:00`).where('t.created_at','<',`${to} 00:00:00`).select('t.category_id','c.name as category_name','t.owner_unit_id','u.name as unit_name').count('t.id as count').groupBy('t.category_id','c.name','t.owner_unit_id','u.name');
  return Promise.all([cohort(start,endExclusive),cohort(previousStart,previousEndExclusive)]);
}

export async function getTeamBacklogRows(client=db){
  const total=await client('tickets').whereIn('status',['OPEN','IN_PROGRESS','PENDING_USER']).select(client.raw("COUNT(*) AS open_count,SUM(assignee_id IS NULL) AS unassigned_count,SUM(status='PENDING_USER') AS waiting_user_count,SUM(ticket_kind='SERVICE_REQUEST' AND approval_status='PENDING') AS pending_approval_count")).first();
  const teams=await client('tickets as t').leftJoin('support_units as u','u.id','t.owner_unit_id').whereIn('t.status',['OPEN','IN_PROGRESS','PENDING_USER']).select('t.owner_unit_id','u.name as unit_name').select(client.raw("COUNT(*) AS open_count,SUM(t.assignee_id IS NULL) AS unassigned_count,SUM(t.status='PENDING_USER') AS waiting_user_count,SUM(t.ticket_kind='SERVICE_REQUEST' AND t.approval_status='PENDING') AS pending_approval_count")).groupBy('t.owner_unit_id','u.name').orderBy('open_count','desc').orderBy('t.owner_unit_id').limit(21);
  const [[clock]]=await client.raw('SELECT UTC_TIMESTAMP(3) AS as_of_utc');return{total,teams,asOf:clock.as_of_utc};
}

export function getRecentTicketsForHotspotDetection(sinceDate, client = db) {
  return client('tickets')
    .leftJoin('categories', 'categories.id', 'tickets.category_id')
    .leftJoin('support_units', 'support_units.id', 'tickets.owner_unit_id')
    .where('tickets.created_at', '>=', sinceDate)
    .where('tickets.ticket_kind','INCIDENT')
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
