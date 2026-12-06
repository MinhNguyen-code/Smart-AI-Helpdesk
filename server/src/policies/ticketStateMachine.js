import { allowedActions, isReporter, requiresOverride, workflowError } from './ticketWorkflowPolicy.js';
import {assertServiceApproval} from './serviceApprovalPolicy.js';

const reject = (status, code, message) => { throw workflowError(status, code, message); };
const invalid = message => reject(400, 'INVALID_INPUT', message);
const conflict = (code, message) => reject(409, code, message);
const transition = {
  OPEN: { IN_PROGRESS: 'start' },
  IN_PROGRESS: { PENDING_USER: 'request_information', RESOLVED: 'resolve' },
  PENDING_USER: { IN_PROGRESS: 'resume' },
  RESOLVED: { CLOSED: 'confirm', IN_PROGRESS: 'reopen' },
};
const fiveOnly = new Set(['request_information', 'resume', 'confirm', 'reopen']);
const operations = new Set(['status', 'assign', 'acknowledge', 'comment', 'attach']);
const events = {
  start: 'STATUS_CHANGED', request_information: 'INFORMATION_REQUESTED', resume: 'WORK_RESUMED',
  resolve: 'RESOLVED', confirm: 'CLOSED', reopen: 'REOPENED',
};

function requiredText(value, label, max = 1000) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) invalid(`${label} is required (maximum ${max} characters)`);
  return value.trim();
}

export function planTicketMutation(user, ticket, operation, input = {}, options = {}, now = new Date()) {
  if (!operations.has(operation)) invalid('Unknown ticket operation');
  if (ticket.status === 'CLOSED') conflict('INVALID_TICKET_STATE', 'Closed tickets cannot be changed');
  let action = operation;
  if (operation === 'status') {
    if (typeof input.status !== 'string') invalid('Status is required');
    const edges = transition[ticket.status];
    action = edges && Object.hasOwn(edges, input.status) ? edges[input.status] : null;
    if (!action || (!options.fiveStates && fiveOnly.has(action))) conflict('INVALID_TRANSITION', 'Invalid ticket status transition');
  } else if (operation === 'assign') {
    const id = input.assignee_id;
    if (id !== null && (!Number.isSafeInteger(id) || id < 1)) invalid('Valid assignee required');
    if (user.role === 'IT_AGENT' && id !== user.id) reject(403, 'ACTION_FORBIDDEN', 'Agents can only claim tickets for themselves');
    action = user.role === 'IT_AGENT' ? 'claim' : id === null ? 'unassign' : 'assign';
  } else if (operation === 'comment') {
    const visibility = input.visibility ?? 'public';
    if (!['public', 'internal'].includes(visibility)) invalid('Invalid comment visibility');
    action = visibility === 'public' ? 'reply_public' : 'reply_internal';
  }
  assertServiceApproval(ticket,action);
  if (!allowedActions(user, ticket, options).includes(action)) reject(403, 'ACTION_FORBIDDEN', 'Action is not allowed for this ticket');

  const changes = {};
  const history = [];
  let comment, notice, reason;
  if (requiresOverride(user, ticket, action)) {
    reason = requiredText(operation === 'status' ? input.override_reason : input.reason, 'Admin oversight reason');
  }
  const handlerResponds = !isReporter(user, ticket) && (user.role === 'IT_AGENT' || user.role === 'ADMIN');
  function publicComment(text) {
    comment = { message: text, visibility: 'public' };
    if (handlerResponds && !ticket.first_response_at) changes.first_response_at = now;
  }
  function changeStatus(status, eventType, note) {
    changes.status = status;
    history.push({ event_type: eventType, old_value: ticket.status, new_value: status, note });
  }

  if (operation === 'assign') {
    const id = input.assignee_id;
    if (id === ticket.reporter_id) invalid('Reporter cannot be assigned to their own ticket');
    if (id === ticket.assignee_id) conflict('ASSIGNMENT_UNCHANGED', 'Assignment is unchanged');
    if (ticket.assignee_id != null) reason = requiredText(input.reason, 'Reassignment or unassignment reason');
    changes.assignee_id = id;
    history.push({ event_type: 'ASSIGNED', old_value: ticket.assignee_id == null ? null : String(ticket.assignee_id),
      new_value: id == null ? null : String(id) });
    notice = id == null ? null : { type: 'ASSIGNED', recipients: [id] };
  } else if (operation === 'acknowledge') {
    changes.acknowledged_at = now;
    history.push({ event_type: 'ACKNOWLEDGED', new_value: now.toISOString() });
  } else if (operation === 'comment') {
    const message = requiredText(input.message, 'Comment', 10000);
    if (action === 'reply_public') {
      publicComment(message);
      const fromReporter = isReporter(user, ticket);
      if (fromReporter && ticket.status === 'PENDING_USER') changeStatus('IN_PROGRESS', 'WORK_RESUMED');
      notice = { type: 'TICKET_REPLY', recipients: [fromReporter ? ticket.assignee_id : ticket.reporter_id], adminFallback: fromReporter };
    } else {
      comment = { message, visibility: 'internal' };
    }
  } else if (operation === 'status') {
    if (action === 'request_information' || action === 'resolve') {
      publicComment(requiredText(input.message, action === 'resolve' ? 'Resolution summary' : 'Public question', 10000));
      notice = { type: events[action], recipients: [ticket.reporter_id] };
    } else if (action === 'resume') {
      const resumeReason = requiredText(input.reason, 'Resume reason');
      changeStatus(input.status, events[action], resumeReason);
    } else if (action === 'reopen') {
      publicComment(requiredText(input.reason, 'Reopen reason'));
      notice = { type: 'REOPENED', recipients: [ticket.assignee_id], adminFallback: true };
    } else if (action === 'confirm') {
      changes.closed_at = now;
      notice = { type: 'CLOSED', recipients: [ticket.assignee_id], adminFallback: true };
    }
    if (action !== 'resume') changeStatus(input.status, events[action]);
    if (action === 'resolve' && !ticket.resolved_at) changes.resolved_at = now;
  }

  return { action, changes, history, comment, notice, reason };
}
