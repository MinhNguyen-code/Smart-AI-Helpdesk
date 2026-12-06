const activeStates = new Set(['OPEN', 'IN_PROGRESS', 'PENDING_USER']);
const roles = new Set(['ADMIN', 'IT_AGENT', 'END_USER']);
const staffActions = new Set(['acknowledge', 'start', 'request_information', 'resume', 'resolve', 'reply_public', 'reply_internal', 'attach']);

export function workflowError(statusCode, code, message) {
  return Object.assign(new Error(message), { statusCode, code });
}

export function isActiveUser(user) {
  return (user?.is_active === 1 || user?.is_active === true) && roles.has(user.role);
}

export function isReporter(user, ticket) {
  return user?.id === ticket.reporter_id;
}

export function canViewTicket(user, ticket) {
  if (!isActiveUser(user) || !ticket) return false;
  return user.role === 'ADMIN' || isReporter(user, ticket) ||
    (user.role === 'IT_AGENT' && (ticket.assignee_id == null || user.id === ticket.assignee_id));
}

export function visibleTicketQuery(query, user) {
  if (!isActiveUser(user)) return query.whereRaw('1 = 0');
  if (user.role === 'ADMIN') return query;
  if (user.role === 'END_USER') return query.where('reporter_id', user.id);
  return query.where(q => q.whereNull('assignee_id').orWhere('assignee_id', user.id).orWhere('reporter_id', user.id));
}

export function requiresOverride(user, ticket, action) {
  return user.role === 'ADMIN' && staffActions.has(action) &&
    !(isReporter(user, ticket) && ['reply_public', 'attach'].includes(action));
}

export function allowedActions(user, ticket, { fiveStates = false } = {}) {
  if (!canViewTicket(user, ticket)) return [];
  if(['PENDING','REJECTED'].includes(ticket.approval_status))return isReporter(user,ticket)||user.role==='ADMIN'||user.id===ticket.assignee_id?['reply_public','attach']:[];
  const { status, assignee_id: assigneeId } = ticket;
  const reporter = isReporter(user, ticket);
  if (status === 'RESOLVED') return fiveStates && reporter ? ['confirm', 'reopen'] : [];
  if (!activeStates.has(status) || (status === 'PENDING_USER' && !fiveStates)) return [];
  const actions = [];
  if (user.role === 'ADMIN') {
    actions.push('assign');
    if (status === 'OPEN' && assigneeId != null) actions.push('unassign');
  }
  if (!reporter && user.role === 'IT_AGENT' && assigneeId == null) actions.push('claim');

  const handling = assigneeId != null && (
    user.role === 'ADMIN' || (user.role === 'IT_AGENT' && !reporter && assigneeId === user.id)
  );
  if (reporter || handling) actions.push('reply_public', 'attach');
  if (!handling) return actions;
  actions.push('reply_internal');
  if (!ticket.acknowledged_at) actions.push('acknowledge');
  if (status === 'OPEN') actions.push('start');
  if (status === 'IN_PROGRESS') {
    actions.push('resolve');
    if (fiveStates) actions.push('request_information');
  }
  if (status === 'PENDING_USER') actions.push('resume');
  return actions;
}
