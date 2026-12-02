import { Router } from 'express';
import {
  handleCreateChatMessage,
  handleListChatMessages,
  handleListChatParticipants,
} from '../controllers/chatController.js';
import { requireActiveUser, requireAuth } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use('/chat', requireAuth, requireActiveUser);
router.get('/chat/messages', asyncHandler(handleListChatMessages));
router.post('/chat/messages', asyncHandler(handleCreateChatMessage));
router.get('/chat/participants', asyncHandler(handleListChatParticipants));

export default router;
