import { createHash, randomUUID } from 'node:crypto';
import { calculateDeadlines, classifyPriority } from '../policies/ticketPolicy.js';
import { createNotifications } from './notificationService.js';
import { isActiveUser, workflowError } from '../policies/ticketWorkflowPolicy.js';

function creationCode(actorId, requestId) {
  if (requestId === undefined) return randomUUID().replaceAll('-', '');
  if (typeof requestId !== 'string' || !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(requestId)) {
    throw workflowError(400, 'INVALID_INPUT', 'Invalid ticket request ID');
  }
  // Use the existing unique ticket_code. Bind the UUID to its reporter.
  return createHash('sha256').update(`ticket-create-v1:${actorId}:${requestId.toLowerCase()}`).digest('hex').slice(0, 32);
}

export async function createWorkflowTicket(db, actorId, input = {}) {
  const { title, description, impact, category_id: categoryId, request_id: requestId } = input ?? {};
  if (typeof title !== 'string' || !title.trim() || title.length > 255 ||
      typeof description !== 'string' || !description.trim() || description.length > 20000 ||
      !['individual', 'department', 'organization'].includes(impact) ||
      !Number.isSafeInteger(categoryId) || categoryId < 1) {
    throw workflowError(400, 'INVALID_INPUT', 'Invalid ticket fields');
  }
  const fields = { title: title.trim(), description: description.trim(), impact, category_id: categoryId };
  const code = creationCode(actorId, requestId);
  async function createOrRead(replayOnly = false) {
    return db.transaction(async trx => {
      const actor = await trx('users').where('id', actorId).select('id', 'role', 'is_active').forShare().first();
      if (!isActiveUser(actor)) throw workflowError(401, 'ACCOUNT_INACTIVE', 'Account inactive');
      if (requestId) {
        const previous = await trx('tickets').where({ ticket_code: code, reporter_id: actorId }).first();
        if (previous) {
          if (Object.entries(fields).some(([key, value]) => previous[key] !== value)) {
            throw workflowError(409, 'REQUEST_ID_REUSED', 'Ticket request ID was already used for different fields');
          }
          return { actor, ticket: previous, created: false };
        }
      }
      if (replayOnly) return null;
      if (!await trx('categories').where({ id: categoryId, is_active: true }).first()) {
        throw workflowError(400, 'INVALID_INPUT', 'Invalid category');
      }
      const decision = classifyPriority(fields, await trx('priority_rules').where({ is_active: true }));
      const policy = await trx('sla_policies').where({ priority: decision.priority, is_active: true }).first();
      if (!policy) throw workflowError(503, 'SLA_POLICY_UNAVAILABLE', 'SLA policy unavailable');
      const deadlines = calculateDeadlines(new Date(), policy);
      const [id] = await trx('tickets').insert({ ...fields, reporter_id: actorId, ticket_code: code,
        priority: decision.priority, priority_reason: decision.reason, priority_evidence: JSON.stringify(decision.evidence), ...deadlines });
      const [historyId] = await trx('ticket_history').insert({ ticket_id: id, actor_id: actorId, event_type: 'CREATED', new_value: 'OPEN' });
      const staff = await trx('users').where({ is_active: true }).whereIn('role', ['ADMIN', 'IT_AGENT']).select('id');
      await createNotifications(trx, staff.filter(user => user.id !== actorId).map(user => ({
        recipient_id: user.id, ticket_id: id, notification_type: 'TICKET_CREATED', title: 'Yêu cầu hỗ trợ mới',
        message: 'Có yêu cầu mới trong hàng đợi.', deduplication_key: `created:${id}:${user.id}`,
      })));
      await trx('audit_logs').insert({ actor_id: actorId, action: 'TICKET_CREATED', entity_type: 'ticket', entity_id: String(id),
        safe_metadata: JSON.stringify({ version: 1, history_id: historyId, new_value: 'OPEN' }) });
      return { actor, ticket: await trx('tickets').where('id', id).first(), created: true };
    });
  }
  try { return await createOrRead(); }
  catch (error) {
    if (requestId && error.code === 'ER_DUP_ENTRY') {
      // Concurrent inserts contend on the unique index, then the loser looks up the committed ticket.
      const replay = await createOrRead(true);
      if (replay) return replay;
    }
    throw error;
  }
}
