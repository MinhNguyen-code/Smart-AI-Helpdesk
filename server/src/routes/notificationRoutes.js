import { Router } from 'express';
import {
  handleListNotifications,
  handleMarkAllNotificationsRead,
  handleMarkNotificationRead,
} from '../controllers/notificationController.js';
import { requireActiveUser, requireAuth } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use('/notifications', requireAuth, requireActiveUser);

router.get('/notifications', asyncHandler(handleListNotifications));
router.patch('/notifications/:id/read', asyncHandler(handleMarkNotificationRead));
router.post('/notifications/read-all', asyncHandler(handleMarkAllNotificationsRead));

export default router;
