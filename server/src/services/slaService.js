import { db } from '../db/index.js';
import { fail } from '../errors/AppError.js';
import { hasRouting } from '../policies/routingPolicy.js';
import { insertAuditLog } from '../repositories/auditRepository.js';
import { findNotificationByDeduplicationKey } from '../repositories/notificationRepository.js';
import {
  findSlaPolicyById,
  findSlaPolicyByPriorityForUpdate,
  listSlaPolicies,
  updateSlaPolicyById,
} from '../repositories/slaRepository.js';
import { findTicketByIdForUpdate, listSlaCandidateIdsPage } from '../repositories/ticketRepository.js';
import { listActiveStaffUsers } from '../repositories/userRepository.js';
import { createNotifications } from './notificationService.js';
import { routingRecipients } from './routingService.js';

export function getSlaPolicies(database = db) {
  return listSlaPolicies(undefined, database);
}

export async function updateSlaPolicy(
  { priority, response_minutes, resolution_minutes, is_active },
  actorId,
  database = db
) {
  return database.transaction(async trx => {
    const before = await findSlaPolicyByPriorityForUpdate(priority, trx);
    if (!before) fail(404, 'SLA policy not found');
    await updateSlaPolicyById(
      before.id,
      {
        response_minutes,
        resolution_minutes,
        is_active,
        updated_at: new Date(),
      },
      trx
    );
    await insertAuditLog(
      {
        actor_id: actorId,
        action: 'SLA_POLICY_UPDATED',
        entity_type: 'sla_policy',
        entity_id: String(before.id),
        safe_metadata: {
          priority,
          response_minutes,
          resolution_minutes,
          is_active,
        },
      },
      trx
    );
    return findSlaPolicyById(before.id, trx);
  });
}

export async function runSlaCheck(database = db, afterId = 0, now = new Date()) {
  const tickets = await listSlaCandidateIdsPage(afterId, 100, database, now);
  let notified = 0;
  for (const candidate of tickets) {
    notified += await database.transaction(async trx => {
      const ticket = await findTicketByIdForUpdate(candidate.id, trx);
      // Historical breaches remain in analytics. Alerts concern current work;
      // recheck under the lock in case resolution raced the candidate scan.
      if (!ticket || !['OPEN','IN_PROGRESS','PENDING_USER'].includes(ticket.status)) return 0;
      let staff;
      if(hasRouting(ticket))staff=(await routingRecipients(trx,ticket)).map(id=>({id}));
      else{
        const recipients=listActiveStaffUsers(trx).select('id');
        if(ticket.owner_unit_id||ticket.assignee_id)recipients.where(scope=>scope.where('role','ADMIN').orWhere('id',ticket.reporter_id).orWhere('id',ticket.assignee_id||0).orWhereIn('id',trx('support_unit_memberships').where('unit_id',ticket.owner_unit_id||0).select('user_id')));
        staff=await recipients;
      }
      let count = 0;
      for (const [kind, deadlineField, completedField] of [
        ['response', 'response_deadline_at', 'first_response_at'],
        ['resolution', 'resolution_deadline_at', 'resolved_at'],
      ]) {
        // While a ticket is paused waiting for the reporter (PENDING_USER), resolution SLA clock is paused.
        if (kind === 'resolution' && ticket.status === 'PENDING_USER') continue;
        const deadline = ticket[deadlineField] && new Date(ticket[deadlineField]);
        const completed = ticket[completedField] && new Date(ticket[completedField]);
        if (!deadline || deadline >= now || (completed && completed <= deadline)) continue;
        for (const recipient of staff) {
          const key = `sla:${ticket.id}:${kind}:${recipient.id}`;
          if (await findNotificationByDeduplicationKey(key, trx)) continue;
          await createNotifications(trx, [
            {
              recipient_id: recipient.id,
              ticket_id: ticket.id,
              notification_type: 'SLA_BREACH',
              title: 'Ticket quá hạn SLA',
              message: `Ticket ${ticket.ticket_code}: ${kind === 'response' ? 'quá hạn phản hồi' : 'quá hạn xử lý'}`,
              deduplication_key: key,
            },
          ]);
          count++;
        }
      }
      return count;
    });
  }
  return {
    checked: tickets.length,
    notified,
    cursor: tickets.length === 100 ? tickets.at(-1).id : 0,
  };
}
