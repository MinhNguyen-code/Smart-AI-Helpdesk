import { Router } from 'express';
import {
  handleCreateUser,
  handleListUsers,
  handleUpdateUser,
  handleAccessRequests,
  handleAccessDecision,
} from '../controllers/userController.js';
import { requireActiveAdmin, requireAuth } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use('/users', requireAuth, requireActiveAdmin);
router.get('/users/access-requests', asyncHandler(handleAccessRequests));
router.post('/users/access-requests/:id/decision', asyncHandler(handleAccessDecision));
router.get('/users', asyncHandler(handleListUsers));
router.post('/users', asyncHandler(handleCreateUser));
router.patch('/users/:id', asyncHandler(handleUpdateUser));

export default router;
