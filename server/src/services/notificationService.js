import { db } from '../db/index.js';
import { fail } from '../errors/AppError.js';
import { insertEmailOutboxRow } from '../repositories/emailOutboxRepository.js';
import {
  countUnreadUserNotifications,
  insertNotification,
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../repositories/notificationRepository.js';

export async function createNotifications(trx, rows) {
  const ids = [];
  for (const row of rows) {
    const id = await insertNotification(row, trx);
    await insertEmailOutboxRow(id, new Date(), trx);
    ids.push(id);
  }
  return ids;
}

export async function getUserNotificationInbox(userId, database = db) {
  const [items, unreadCount] = await Promise.all([
    listUserNotifications(userId, 50, database),
    countUnreadUserNotifications(userId, database),
  ]);
  return { items, unreadCount };
}

export async function markUserNotificationAsRead(notificationId, userId, database = db) {
  const updated = await markNotificationRead(notificationId, userId, database);
  if (!updated) fail(404, 'Notification not found');
}

export async function markAllUserNotificationsAsRead(userId, database = db) {
  await markAllNotificationsRead(userId, database);
}
