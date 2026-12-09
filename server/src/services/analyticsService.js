import { db } from '../db/index.js';
import { detectOutageHotspots } from '../policies/outageDetectorPolicy.js';
import {
  getAnalyticsCategoryRows,
  getAnalyticsDailyRows,
  getAnalyticsPriorityRows,
  getAnalyticsSummaryRow,
  getRecentTicketsForHotspotDetection,
  getAnalyticsReopenRow,
  getIncidentRecurrenceRows,
  getTeamBacklogRows,
} from '../repositories/analyticsRepository.js';
import {diagnosticMetrics} from './diagnosticService.js';
import {knowledgeUsageMetrics} from './knowledgeService.js';
import {csatMetrics} from './csatService.js';
import {fail} from '../errors/AppError.js';

export async function getAnalyticsSummary(dateRange, database = db) {
  const row = await getAnalyticsSummaryRow(dateRange, database);
  const total = Number(row.total);
  const evaluated = Number(row.sla_evaluated || 0);
  const compliant = Number(row.sla_compliant || 0);
  const resolvedCount = Number(row.resolved_count || 0);
  return {
    total,
    incidentTotal:Number(row.incident_total||0),
    incidentOpenCount:Number(row.incident_open_count||0),
    incidentInProgressCount:Number(row.incident_in_progress_count||0),
    incidentResolvedCount:Number(row.incident_resolved_count||0),
    incidentMttrSeconds:row.incident_mttr_seconds==null?null:Number(row.incident_mttr_seconds),
    incidentMttrCount:Number(row.incident_mttr_count||0),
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

const utcDate=millis=>new Date(millis).toISOString().slice(0,10);
function metricQuery(range){return{startDate:range.start,endDate:utcDate(Date.parse(`${range.endExclusive}T00:00:00Z`)-86400000)};}
export async function getAnalyticsServiceSignals(user,range,database=db){
  if(user?.role!=='ADMIN')fail(403,'Báo cáo dành cho quản trị viên.');
  const duration=Date.parse(`${range.endExclusive}T00:00:00Z`)-Date.parse(`${range.start}T00:00:00Z`),previous={previousStart:utcDate(Date.parse(`${range.start}T00:00:00Z`)-duration),previousEndExclusive:range.start};
  const [selfService,knowledge,csat,reopened,recurrence,workload]=await Promise.all([
    diagnosticMetrics(metricQuery(range),database),knowledgeUsageMetrics(user,metricQuery(range),database),csatMetrics(user,metricQuery(range),database),getAnalyticsReopenRow(range,database),getIncidentRecurrenceRows(range,previous,database),getTeamBacklogRows(database),
  ]);
  const [current,prior]=recurrence,priorGroups=new Map(prior.map(row=>[`${row.category_id??'none'}:${row.owner_unit_id??'none'}`,Number(row.count)]));
  const repeatGroups=current.filter(row=>priorGroups.has(`${row.category_id??'none'}:${row.owner_unit_id??'none'}`)).map(row=>({category_id:row.category_id,category_name:row.category_name||'Chưa phân loại',unit_id:row.owner_unit_id,unit_name:row.unit_name||'Chưa phân đội',current_reports:Number(row.count),previous_reports:priorGroups.get(`${row.category_id??'none'}:${row.owner_unit_id??'none'}`)})).sort((a,b)=>b.current_reports-a.current_reports||b.previous_reports-a.previous_reports);
  const total=workload.total||{};
  return{
    range,
    selfService:{percent:selfService.self_service_resolution_percent,resolved:selfService.counts.RESOLVED||0,unresolved:selfService.counts.UNRESOLVED||0,notTried:selfService.counts.NOT_TRIED||0,formula:selfService.formula,source:selfService.source},
    knowledgeReuse:{reuses:knowledge.reuses,articles:knowledge.articles,formula:`${knowledge.formula} Article count is distinct article_id, not distinct revisions.`,source:'knowledge_usage redirect events recorded from published knowledge results, grouped by UTC day'},
    csat:{eligible:csat.eligible,responses:csat.responses,averageRating:csat.average_rating,responsePercent:csat.response_percent,resolutionConfirmed:csat.resolution_confirmed,formula:csat.formula,source:csat.source},
    reopened:{tickets:Number(reopened?.reopened_tickets||0),events:Number(reopened?.reopen_events||0),formula:'Distinct ticket IDs with a REOPENED history event in the selected UTC interval; event count is reported separately.',source:'ticket_history.event_type=REOPENED, event created_at (UTC)'},
    incidentRecurrence:{currentWindow:{start:range.start,endExclusive:range.endExclusive},previousWindow:{start:previous.previousStart,endExclusive:previous.previousEndExclusive},groupCount:repeatGroups.length,reportedGroups:repeatGroups.slice(0,20),hasMore:repeatGroups.length>20,formula:'Incident report groups present in both adjacent equal-length UTC windows, grouped by category and owner team.',source:'tickets created_at, ticket_kind=INCIDENT, current category and owner team',limitation:'Repeat-reporting signal only. Matching category/team does not verify the same underlying cause; no recurrence relationship is recorded.'},
    workload:{asOfUtc:workload.asOf,openTickets:Number(total.open_count||0),unassigned:Number(total.unassigned_count||0),waitingForUser:Number(total.waiting_user_count||0),pendingServiceApproval:Number(total.pending_approval_count||0),teams:workload.teams.slice(0,20).map(row=>({unitId:row.owner_unit_id,unitName:row.unit_name||'Chưa phân đội',openTickets:Number(row.open_count),unassigned:Number(row.unassigned_count||0),waitingForUser:Number(row.waiting_user_count||0),pendingServiceApproval:Number(row.pending_approval_count||0)})),hasMore:workload.teams.length>20,formula:'Current OPEN, IN_PROGRESS and PENDING_USER tickets grouped by current owner team; queue dimensions may overlap.',source:'tickets current status, assignee, ticket kind and approval status; snapshot time is UTC'},
  };
}

export function assembleServiceAnalytics(summary,signals){return{...signals,mttr:{incidentSeconds:summary.incidentMttrSeconds,eligibleIncidents:summary.incidentMttrCount,formula:'Average first recorded resolved_at minus ticket created_at for INCIDENT tickets in the selected creation cohort.',source:'tickets.created_at and first recorded resolved_at, UTC'},sla:{compliancePercent:summary.slaCompliancePercent,compliant:summary.slaCompliant,evaluated:summary.slaEvaluated,breached:summary.slaBreachedCount,formula:'Compliant / resolved or closed tickets with both deadlines and both on-time first response and resolution; breach count separately also includes active tickets.',source:'ticket response/resolution snapshots and lifecycle timestamps'}};}

export async function getAnalyticsReport(user,range,database=db){
  if(user?.role!=='ADMIN')fail(403,'Báo cáo dành cho quản trị viên.');
  const [summary,daily,prioritiesData,categories,hotspots,signals]=await Promise.all([
    getAnalyticsSummary(range,database),getAnalyticsDaily(range,database),getAnalyticsPriorities(range,database),getAnalyticsCategories(range,database),getAnalyticsHotspots({windowMinutes:60,minTicketCount:3},new Date(),database),getAnalyticsServiceSignals(user,range,database),
  ]);
  return{summary,daily,prioritiesData,categories,hotspots,serviceMetrics:assembleServiceAnalytics(summary,signals)};
}
