import { allowedActions, isReporter, requiresOverride, visibleTicketQuery, workflowError } from '../policies/ticketWorkflowPolicy.js';

const publicEvents = ['CREATED', 'ACKNOWLEDGED', 'ASSIGNED', 'STATUS_CHANGED', 'ATTACHMENT_ADDED',
  'SERVICE_APPROVAL_DECIDED',
  'INFORMATION_REQUESTED', 'WORK_RESUMED', 'RESOLVED', 'REOPENED', 'CLOSED'];
const publicHistoryColumns = ['event.id', 'event.event_type', 'event.old_value', 'event.new_value', 'event.created_at'];
const publicTicketColumns = ['id', 'ticket_code', 'title', 'description', 'reporter_id', 'reporter_name',
  'ticket_kind','catalog_service_id','service_snapshot','service_answers','approval_status','approval_note','approval_at',
  'assignee_id', 'assignee_name', 'category_id', 'impact', 'priority', 'status', 'version', 'created_at',
  'updated_at', 'acknowledged_at', 'first_response_at', 'resolved_at', 'closed_at',
  'response_deadline_at', 'resolution_deadline_at'];
export const canReadInternal = (user, ticket) => user.role === 'ADMIN' ||
  (user.role === 'IT_AGENT' && !isReporter(user, ticket) && user.id === ticket.assignee_id);

export function workflowTicketQuery(database, user, scope) {
  const ticket = visibleTicketQuery(database('tickets'), user);
  if (!scope || scope === 'all') return ticket;
  if (scope === 'mine') return ticket.where(user.role === 'IT_AGENT' ? 'assignee_id' : 'reporter_id', user.id);
  if (scope === 'unassigned' && ['ADMIN', 'IT_AGENT'].includes(user.role)) return ticket.whereNull('assignee_id');
  throw workflowError(400, 'INVALID_INPUT', 'Invalid ticket scope');
}

export function workflowHistoryQuery(database, ticket, user) {
  const history = database('ticket_history as event').where('event.ticket_id', ticket.id);
  if (canReadInternal(user, ticket)) return history.select('event.*');
  return history.select(publicHistoryColumns).where(builder => builder.whereIn('event.event_type', publicEvents).orWhere(q =>
    q.where('event.event_type', 'COMMENT_ADDED').whereExists(
      database('ticket_comments as visible_comment').select(database.raw('1'))
        .whereColumn('visible_comment.id', 'event.new_value')
        .where('visible_comment.ticket_id', ticket.id).where('visible_comment.visibility', 'public'))));
}

export function publicTicketFields(ticket) {
  return Object.fromEntries(publicTicketColumns.filter(key => Object.hasOwn(ticket, key)).map(key => [key, ticket[key]]));
}

export function presentWorkflowTicket(user, ticket, options) {
  const actions = allowedActions(user, ticket, options);
  const visible = canReadInternal(user, ticket) ? ticket : publicTicketFields(ticket);
  return { ...visible, allowed_actions: actions,
    oversight_actions: actions.filter(action => requiresOverride(user, ticket, action)) };
}
