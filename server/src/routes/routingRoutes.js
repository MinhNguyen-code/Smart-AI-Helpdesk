import { Router } from 'express';
import {
  handleGetRoutingCapabilities,
  handleGetRoutingMe,
  handleGetRoutingSettings,
  handleGetRoutingUnits,
  handleManualTicketRoute,
  handleSaveRoutingSettings,
  handleUpdateRoutingAvailability,
} from '../controllers/routingController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use('/routing', requireAuth);
router.get('/routing/capabilities', asyncHandler(handleGetRoutingCapabilities));
router.get('/routing/units', asyncHandler(handleGetRoutingUnits));
router.get('/routing/settings', asyncHandler(handleGetRoutingSettings));
router.put('/routing/settings', asyncHandler(handleSaveRoutingSettings));
router.get('/routing/me', asyncHandler(handleGetRoutingMe));
router.patch('/routing/availability', asyncHandler(handleUpdateRoutingAvailability));

router.patch('/tickets/:id/routing', requireAuth, asyncHandler(handleManualTicketRoute));

export default router;
