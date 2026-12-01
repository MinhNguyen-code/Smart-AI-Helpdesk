import {
  getUserNotificationInbox,
  markAllUserNotificationsAsRead,
  markUserNotificationAsRead,
} from '../services/notificationService.js';
import { validateNotificationId } from '../validators/notificationValidator.js';

export async function handleListNotifications(req, res) {
  res.json(await getUserNotificationInbox(req.notificationUserId));
}

export async function handleMarkNotificationRead(req, res) {
  const id = validateNotificationId(req.params.id);
  await markUserNotificationAsRead(id, req.notificationUserId);
  res.status(204).end();
}

export async function handleMarkAllNotificationsRead(req, res) {
  await markAllUserNotificationsAsRead(req.notificationUserId);
  res.status(204).end();
}
