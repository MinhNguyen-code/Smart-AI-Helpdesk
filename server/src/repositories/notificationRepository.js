import { db } from '../db/index.js';
import { visibleConversations } from './conversationRepository.js';
import { buildAuthorizedTicketQuery } from './ticketRepository.js';
import {serviceNoticeScope,visibleItServices} from './serviceStatusRepository.js';
import {appointmentNotificationScope,appointmentRecipientsScope} from './appointmentRepository.js';

function inboxQuery(recipientId, client, user) {
  const query = client('notifications').where({ recipient_id: recipientId });
  if (user) query.where(scope => scope.whereNull('conversation_id').orWhereIn('conversation_id', visibleConversations(user, client).select('c.id')))
    .where(scope => scope.whereNull('ticket_id').orWhereIn('ticket_id', buildAuthorizedTicketQuery(client, user).select('tickets.id')));
  if(user)serviceNoticeScope(query,user,client);
  if(user)appointmentNotificationScope(query,user,client);
  if(user)query.where(scope=>scope.whereNot('notification_type','INCIDENT_UPDATE')
    .orWhereIn('ticket_id',client('tickets').where('reporter_id',recipientId).select('id')));
  return query;
}

export async function insertNotification(row, client = db) {
  const [id] = await client('notifications').insert(row);
  return id;
}

export function findNotificationByDeduplicationKey(deduplicationKey, client = db) {
  return client('notifications').where('deduplication_key', deduplicationKey).first();
}

export function listUserNotifications(recipientId, limit = 50, client = db, user) {
  return inboxQuery(recipientId, client, user)
    .select('id', 'ticket_id', 'conversation_id','it_service_id','appointment_id', 'notification_type', 'title', 'message', 'is_read', 'created_at')
    .orderBy('id', 'desc')
    .limit(limit);
}

export async function countUnreadUserNotifications(recipientId, client = db, user) {
  const [{ count }] = await inboxQuery(recipientId, client, user)
    .where({ is_read: false })
    .count('* as count');
  return Number(count);
}

export function markNotificationRead(id, recipientId, client = db) {
  return client('notifications')
    .where({ id, recipient_id: recipientId })
    .update({ is_read: true });
}

export function markAllNotificationsRead(recipientId, client = db) {
  return client('notifications')
    .where({ recipient_id: recipientId, is_read: false })
    .update({ is_read: true });
}

export async function findNotificationWithRecipient(notificationId, client = db) {
  const row=await client('notifications as n')
    .join('users as u', 'u.id', 'n.recipient_id')
    .where('n.id', notificationId)
    .select('n.title', 'n.message','n.notification_type','n.ticket_id','n.conversation_id','n.it_service_id','n.appointment_id','n.service_subscription_key','n.recipient_id','u.role', 'u.email', 'u.is_active')
    .first();
  if(!row?.is_active)return null;
  const user={id:row.recipient_id,role:row.role};
  if(row.notification_type==='APPOINTMENT_UPDATE'&&!row.appointment_id)return null;
  if(row.appointment_id&&!await appointmentRecipientsScope(user,client).where('a.id',row.appointment_id).first('a.id'))return null;
  // Queueing a notice does not grant access indefinitely: reassignment, role
  // changes and membership revocation must also apply at actual dispatch.
  if(row.ticket_id&&!await buildAuthorizedTicketQuery(client,user).where('tickets.id',row.ticket_id).select('tickets.id').first())return null;
  if(row.notification_type==='INCIDENT_UPDATE'&&!await client('tickets').where({id:row.ticket_id,reporter_id:user.id}).first('id'))return null;
  if(row.conversation_id&&!await visibleConversations(user,client).where('c.id',row.conversation_id).select('c.id').first())return null;
  if(row.it_service_id&&!await visibleItServices(user,client).join('service_subscriptions as sub','sub.service_id','s.id').where({'s.id':row.it_service_id,'sub.user_id':user.id,'sub.is_active':true,'sub.subscription_key':row.service_subscription_key}).select('s.id').first())return null;
  return row;
}
