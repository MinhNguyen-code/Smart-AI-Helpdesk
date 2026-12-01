import { Router } from 'express';
import {
  handleCreateRule,
  handleDeleteRule,
  handleListRules,
  handleListSlaPolicies,
  handleUpdateRule,
  handleUpdateSlaPolicy,
} from '../controllers/ruleController.js';
import { requireActiveAdmin, requireAuth } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(['/rules', '/sla/policies'], requireAuth, requireActiveAdmin);

router.get('/rules', asyncHandler(handleListRules));
router.post('/rules', asyncHandler(handleCreateRule));
router.patch('/rules/:id', asyncHandler(handleUpdateRule));
router.delete('/rules/:id', asyncHandler(handleDeleteRule));

router.get('/sla/policies', asyncHandler(handleListSlaPolicies));
router.put('/sla/policies/:priority', asyncHandler(handleUpdateSlaPolicy));

export default router;
