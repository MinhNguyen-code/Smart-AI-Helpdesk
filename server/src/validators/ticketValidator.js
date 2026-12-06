import { createHash, randomUUID } from 'node:crypto';
import {
  COMMENT_VISIBILITIES,
  FIVE_STATE_TICKET_STATUSES,
  IMPACT_LEVELS,
  PRIORITY_LEVELS,
  ROUTING_STATUSES,
  TICKET_LIST_SCOPES,
  TICKET_LIST_SORTS,
  TICKET_PAGE_SIZE,
  TICKET_STATUSES,
} from '../constants/domainConstants.js';
import { fail } from '../errors/AppError.js';
import { fiveStateWorkflowEnabled } from '../policies/ticketPolicy.js';
import { detectImageMimeType } from '../utils/imageSignature.js';
import { parseIsoDate } from '../utils/dateRange.js';

const UUID_V4_PATTERN = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;

export function deriveTicketCode(actorId, requestId) {
  if (requestId === undefined || requestId === null) {
    return randomUUID().replaceAll('-', '');
  }
  if (typeof requestId !== 'string' || !UUID_V4_PATTERN.test(requestId)) {
    fail(400, 'Invalid ticket request ID', 'INVALID_INPUT');
  }
  return createHash('sha256')
    .update(`ticket-create-v1:${actorId}:${requestId.toLowerCase()}`)
    .digest('hex')
    .slice(0, 32);
}

export function ticketListOptions(input = {}) {
  const page = Number(input.page ?? 1);
  const search = input.search ?? '';
  const priority = input.priority;
  const sort = input.sort ?? 'newest';
  const scope = input.scope ?? 'all';
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > Math.floor(Number.MAX_SAFE_INTEGER / TICKET_PAGE_SIZE) ||
    typeof search !== 'string' ||
    search.length > 200 ||
    (priority !== undefined && !PRIORITY_LEVELS.includes(priority)) ||
    !TICKET_LIST_SORTS.includes(sort) ||
    !TICKET_LIST_SCOPES.includes(scope)
  ) {
    fail(400, 'Invalid ticket list filters');
  }
  const extra = {};
  for (const key of ['category_id', 'unit_id', 'assignee_id']) if (input[key] !== undefined && input[key] !== '') {
    const value = Number(input[key]);
    if (!Number.isSafeInteger(value) || value < 1) fail(400, 'Invalid ticket filter'); extra[key] = value;
  }
  if (input.unassigned !== undefined) { if (!['true', 'false'].includes(String(input.unassigned))) fail(400, 'Invalid assignment filter'); if (String(input.unassigned) === 'true') extra.unassigned = true; }
  if (input.completed !== undefined) { if (!['true', 'false'].includes(String(input.completed))) fail(400, 'Invalid completion filter'); if (String(input.completed) === 'true') extra.completed = true; }
  if (input.sla !== undefined && input.sla !== '') { if (!['soon', 'overdue'].includes(input.sla)) fail(400, 'Invalid SLA filter'); extra.sla = input.sla; }
  for (const key of ['start_date', 'end_date']) if (input[key]) { parseIsoDate(input[key]); extra[key] = input[key]; }
  if (extra.start_date && extra.end_date && extra.start_date > extra.end_date) fail(400, 'Invalid date range');
  return { page, search: search.trim(), priority, sort, scope, ...extra };
}

export function validateTicketStatusFilter(status, fiveStates = fiveStateWorkflowEnabled()) {
  const allowedStatuses = fiveStates ? FIVE_STATE_TICKET_STATUSES : TICKET_STATUSES;
  if (status !== undefined && !allowedStatuses.includes(status)) {
    fail(400, 'Invalid status');
  }
  return status;
}

export function validateTicketRoutingStatusFilter(routingStatus, isRoutingEnabled) {
  if (routingStatus !== undefined) {
    if (!isRoutingEnabled || !ROUTING_STATUSES.includes(routingStatus)) {
      fail(400, 'Invalid routing filter');
    }
  }
  return routingStatus;
}

export function validateCreateTicketInput(body = {}, isRoutingEnabled = false) {
  const { title, description, impact, request_id: requestId } = body;
  const diagnosticSessionId=body.diagnostic_session_id;
  if(diagnosticSessionId!==undefined&&(typeof diagnosticSessionId!=='string'||!/^[a-f0-9]{32}$/.test(diagnosticSessionId)))fail(400,'Invalid diagnostic session','INVALID_INPUT');
  const categoryId = body.category_id ?? null;
  if (requestId !== undefined && requestId !== null) {
    if (typeof requestId !== 'string' || !UUID_V4_PATTERN.test(requestId)) {
      fail(400, 'Invalid ticket request ID', 'INVALID_INPUT');
    }
  }
  if (
    typeof title !== 'string' ||
    !title.trim() ||
    title.length > 255 ||
    typeof description !== 'string' ||
    !description.trim() ||
    description.length > 20000 ||
    !IMPACT_LEVELS.includes(impact) ||
    !((Number.isSafeInteger(categoryId) && categoryId > 0) || (isRoutingEnabled && categoryId === null))
  ) {
    fail(400, 'Invalid ticket fields');
  }
  return {
    title: title.trim(),
    description: description.trim(),
    impact,
    category_id: categoryId,
    ...(requestId ? { request_id: requestId.toLowerCase() } : {}),
    ...(diagnosticSessionId?{diagnostic_session_id:diagnosticSessionId}:{}),
  };
}

export function validateCreateCommentInput(body = {}) {
  const { message, visibility = 'public' } = body;
  if (
    typeof message !== 'string' ||
    !message.trim() ||
    message.length > 10000 ||
    !COMMENT_VISIBILITIES.includes(visibility)
  ) {
    fail(400, 'Invalid comment');
  }
  return { message: message.trim(), visibility };
}

export function validateAssignTicketInput(body = {}) {
  const { assignee_id: assigneeId, version, reason } = body;
  if (!Number.isSafeInteger(assigneeId) || !Number.isSafeInteger(version)) {
    fail(400, 'Invalid assignment');
  }
  return { assigneeId, version, reason };
}

export function validateVersionedTicketInput(body = {}) {
  if (!Number.isSafeInteger(body?.version)) {
    fail(400, 'Version required');
  }
  return {
    version: body.version,
    status: body.status,
    ...(typeof body.message === 'string' ? { message: body.message.trim() } : {}),
    ...(typeof body.reason === 'string' ? { reason: body.reason.trim() } : {}),
  };
}

export function validateUploadedImageFile(file) {
  if (!file || !file.buffer?.length || detectImageMimeType(file.buffer) !== file.mimetype) {
    fail(400, 'Invalid image');
  }
  return file;
}

export function validateSimilarTicketQuery(query = {}) {
  const raw = query.q;
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string' || raw.length > 200) {
    fail(400, 'Invalid similar ticket query');
  }
  return raw.trim();
}
