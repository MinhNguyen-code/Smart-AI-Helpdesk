import { canViewTicket, isActiveUser, workflowError } from '../policies/ticketWorkflowPolicy.js';
import { planTicketMutation } from '../policies/ticketStateMachine.js';
import { createNotifications } from './notificationService.js';

const titles = {
  ASSIGNED: 'Ticket được phân công', TICKET_REPLY: 'Phản hồi mới', INFORMATION_REQUESTED: 'Cần bổ sung thông tin',
  RESOLVED: 'Yêu cầu đã được xử lý', CLOSED: 'Ticket đã đóng', REOPENED: 'Ticket được mở lại',
};

export function versionedNotificationRows(ticket, version, notice, recipients) {
  return [...new Set(recipients)].map(id => ({
    recipient_id: id, ticket_id: ticket.id, notification_type: notice.type,
    title: titles[notice.type], message: `Ticket ${ticket.ticket_code}`,
    deduplication_key: `workflow:${ticket.id}:${version}:${notice.type}:${id}`,
  }));
}

export function createTicketWorkflow(database, { fiveStates = false, clock = () => new Date() } = {}) {
  return async function mutate({ ticketId, actorId, version, operation, input, storeAttachment }) {
    if (!Number.isSafeInteger(ticketId) || ticketId < 1 || !Number.isSafeInteger(version) || version < 1) {
      throw workflowError(400, 'INVALID_INPUT', 'Valid ticket and version required');
    }
    return database.transaction(async trx => {
      const ticket = await trx('tickets').where('id', ticketId).forUpdate().first();
      const user = await trx('users').where('id', actorId).select('id', 'role', 'is_active').forShare().first();
      if (!isActiveUser(user)) throw workflowError(401, 'ACCOUNT_INACTIVE', 'Account inactive');
      if (!canViewTicket(user, ticket)) throw workflowError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
      if (ticket.version !== version) throw workflowError(409, 'STALE_VERSION', 'Ticket changed; refresh before retry');
      const now = clock();
      const plan = planTicketMutation(user, ticket, operation, input, { fiveStates }, now);
      if (plan.changes.assignee_id != null) {
        const assignee = await trx('users').where('id', plan.changes.assignee_id).select('id', 'role', 'is_active').forShare().first();
        if (!isActiveUser(assignee) || assignee.role !== 'IT_AGENT') {
          throw workflowError(400, 'INVALID_INPUT', 'Assignee must be an active agent');
        }
      }
      const nextVersion = version + 1;
      const affected = await trx('tickets').where({ id: ticket.id, version })
        .update({ ...plan.changes, version: nextVersion, updated_at: now });
      if (affected !== 1) throw workflowError(409, 'STALE_VERSION', 'Ticket changed; refresh before retry');
      let comment, attachment;
      if (plan.comment) {
        const [id] = await trx('ticket_comments').insert({ ...plan.comment, ticket_id: ticket.id, author_id: user.id, created_at: now });
        plan.history.push({ event_type: 'COMMENT_ADDED', new_value: String(id) });
        comment = { ...plan.comment, id, ticket_id: ticket.id, author_id: user.id, created_at: now };
      }
      if (operation === 'attach') {
        if (!storeAttachment) throw new Error('Attachment storage adapter required');
        attachment = await storeAttachment(trx, ticket.id, user.id);
        plan.history.push({ event_type: 'ATTACHMENT_ADDED', new_value: String(attachment.id) });
      }
      for (const event of plan.history) {
        const [eventId] = await trx('ticket_history').insert({ ...event, ticket_id: ticket.id, actor_id: user.id, created_at: now });
        await trx('audit_logs').insert({
          actor_id: user.id, action: `TICKET_${event.event_type}`, entity_type: 'ticket', entity_id: String(ticket.id), created_at: now,
          safe_metadata: JSON.stringify({ version: nextVersion, history_id: eventId, old_value: event.old_value,
            new_value: event.new_value, reason: plan.reason || event.note, operation: plan.action }),
        });
      }
      const updated = { ...ticket, ...plan.changes, version: nextVersion, updated_at: now };
      if (plan.notice) {
        const candidates = [...new Set(plan.notice.recipients.filter(id => id != null && (id !== user.id || plan.notice.type === 'ASSIGNED')))];
        const users = await trx('users').whereIn('id', candidates).where('is_active', true).select('id', 'role', 'is_active');
        let ids = users.filter(recipient => canViewTicket(recipient, updated)).map(recipient => recipient.id);
        if (!ids.length && plan.notice.adminFallback) {
          const admins = await trx('users').where({ role: 'ADMIN', is_active: true }).whereNot('id', user.id).select('id');
          ids = admins.map(recipient => recipient.id);
        }
        await createNotifications(trx, versionedNotificationRows(updated, nextVersion, plan.notice, ids));
      }
      return { ticket: updated, comment, attachment };
    });
  };
}
