import { db } from '../db/index.js';

export async function insertNotification(row, client = db) {
  const [id] = await client('notifications').insert(row);
  return id;
}

export function findNotificationByDeduplicationKey(deduplicationKey, client = db) {
  return client('notifications').where('deduplication_key', deduplicationKey).first();
}

export function listUserNotifications(recipientId, limit = 50, client = db) {
  return client('notifications')
    .where({ recipient_id: recipientId })
    .select('id', 'ticket_id', 'notification_type', 'title', 'message', 'is_read', 'created_at')
    .orderBy('id', 'desc')
    .limit(limit);
}

export async function countUnreadUserNotifications(recipientId, client = db) {
  const [{ count }] = await client('notifications')
    .where({ recipient_id: recipientId, is_read: false })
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

export function findNotificationWithRecipient(notificationId, client = db) {
  return client('notifications as n')
    .join('users as u', 'u.id', 'n.recipient_id')
    .where('n.id', notificationId)
    .select('n.title', 'n.message', 'u.email', 'u.is_active')
    .first();
}
