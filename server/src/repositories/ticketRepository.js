import { ACTIVE_TICKET_STATUSES, STAFF_ROLES } from '../constants/domainConstants.js';
import { db } from '../db/index.js';
import { fail } from '../errors/AppError.js';

export function buildAuthorizedTicketQuery(client, user) {
  const query = client('tickets');
  return user.role === 'END_USER' ? query.where('reporter_id', user.id) : query;
}

export function scopeTicketList(database, query, user, scope, routingEnabled) {
  if (scope === 'all') return query;
  if (!STAFF_ROLES.includes(user.role)) fail(403, 'Staff queue required');
  query.whereIn('status', ['OPEN', 'IN_PROGRESS']);
  if (scope === 'mine') return query.where('assignee_id', user.id);
  if (!routingEnabled) fail(400, 'Routing queue unavailable');
  if (scope === 'review') return query.where('routing_status', 'REVIEW_REQUIRED');
  return query.whereIn(
    'owner_unit_id',
    database('support_unit_memberships as member')
      .join('support_units as unit', 'unit.id', 'member.unit_id')
      .where({ 'member.user_id': user.id, 'unit.is_active': true })
      .select('unit.id')
  );
}

export function filterTicketList(query, { search, priority }) {
  if (search) {
    query.where(builder =>
      builder.where('title', 'like', `%${search}%`).orWhere('ticket_code', 'like', `%${search}%`)
    );
  }
  if (priority) query.where('priority', priority);
  return query;
}

export function sortTicketList(query, sort) {
  if (sort === 'sla') {
    query.orderByRaw('resolution_deadline_at IS NULL ASC').orderBy('resolution_deadline_at', 'asc');
  } else if (sort === 'priority') {
    query.orderBy('priority', 'asc');
  }
  return query.orderBy('id', 'desc');
}

export function findAuthorizedTicketById(id, user, client = db) {
  return buildAuthorizedTicketQuery(client, user).where('id', id).first();
}

export function findAuthorizedTicketByIdForUpdate(id, user, client = db) {
  return buildAuthorizedTicketQuery(client, user).where('id', id).forUpdate().first();
}

export function findTicketById(id, client = db) {
  return client('tickets').where('id', id).first();
}

export function findTicketByIdForUpdate(id, client = db) {
  return client('tickets').where('id', id).forUpdate().first();
}

export function findTicketByCodeAndReporter(ticketCode, reporterId, client = db) {
  return client('tickets').where({ ticket_code: ticketCode, reporter_id: reporterId }).first();
}

export async function insertTicket(fields, client = db) {
  const [id] = await client('tickets').insert(fields);
  return id;
}

export function updateTicketById(id, fields, client = db) {
  return client('tickets').where('id', id).update(fields);
}

export function markTicketFirstResponseIfNull(id, at = new Date(), client = db) {
  return client('tickets').where({ id, first_response_at: null }).update({ first_response_at: at });
}

export function countOpenTicketsByAssigneeIds(assigneeIds, exceptTicketId = null, client = db) {
  if (!assigneeIds.length) return Promise.resolve([]);
  const query = client('tickets')
    .whereIn('assignee_id', assigneeIds)
    .whereIn('status', ACTIVE_TICKET_STATUSES);
  if (exceptTicketId) query.whereNot('id', exceptTicketId);
  return query.select('assignee_id').count('* as count').groupBy('assignee_id');
}

export function countAllOpenAssignedTicketsByAssignee(client = db) {
  return client('tickets')
    .whereIn('status', ACTIVE_TICKET_STATUSES)
    .whereNotNull('assignee_id')
    .select('assignee_id')
    .count('* as count')
    .groupBy('assignee_id');
}

export async function countAgentOpenTickets(assigneeId, client = db) {
  const row = await client('tickets')
    .where('assignee_id', assigneeId)
    .whereIn('status', ACTIVE_TICKET_STATUSES)
    .count('* as count')
    .first();
  return Number(row?.count || 0);
}

export function listActiveTicketsForUnit(unitId, client = db) {
  return client('tickets')
    .where('owner_unit_id', unitId)
    .whereIn('status', ACTIVE_TICKET_STATUSES)
    .select('assignee_id');
}

export function listTicketIdsPage(afterId = 0, limit = 100, client = db) {
  return client('tickets').where('id', '>', afterId).orderBy('id').limit(limit).select('id');
}

export function findSimilarAuthorizedTickets(user, keywords, limit = 3, client = db) {
  if (!Array.isArray(keywords) || keywords.length === 0) return Promise.resolve([]);
  return buildAuthorizedTicketQuery(client, user)
    .whereIn('status', ACTIVE_TICKET_STATUSES)
    .where(builder => {
      keywords.forEach(word => {
        builder.orWhere('title', 'like', `%${word}%`);
      });
    })
    .orderBy('id', 'desc')
    .limit(limit)
    .select('id', 'ticket_code', 'title', 'status', 'priority', 'created_at');
}
