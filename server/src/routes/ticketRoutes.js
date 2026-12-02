import { Router } from 'express';
import {
  handleDownloadTicketAttachment,
  handleUploadTicketAttachment,
} from '../controllers/attachmentController.js';
import {
  handleAutoDecomposeTicketSubtasks,
  handleCreateTicketSubtask,
  handleListTicketSubtasks,
  handleUpdateTicketSubtask,
} from '../controllers/subtaskController.js';
import { handleAskCopilot, handleSimulateTicketTriage } from '../controllers/triageController.js';
import {
  handleAcknowledgeTicket,
  handleAssignTicket,
  handleCreateTicket,
  handleCreateTicketComment,
  handleFindSimilarTickets,
  handleGetTicketDetail,
  handleListAgents,
  handleListCategories,
  handleListTicketComments,
  handleListTickets,
  handleUpdateTicketStatus,
} from '../controllers/ticketController.js';
import { requireActiveUser, requireAuth } from '../middleware/authMiddleware.js';
import { uploadSingleImage } from '../middleware/uploadMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(['/tickets', '/categories', '/agents', '/triage', '/copilot'], requireAuth, requireActiveUser);

router.post('/triage/simulate', asyncHandler(handleSimulateTicketTriage));
router.post('/copilot/ask', asyncHandler(handleAskCopilot));
router.get('/categories', asyncHandler(handleListCategories));
router.get('/agents', asyncHandler(handleListAgents));

router.get('/tickets', asyncHandler(handleListTickets));
router.get('/tickets/similar', asyncHandler(handleFindSimilarTickets));
router.post('/tickets', asyncHandler(handleCreateTicket));
router.get('/tickets/:id', asyncHandler(handleGetTicketDetail));

router.post('/tickets/:id/attachments', uploadSingleImage, asyncHandler(handleUploadTicketAttachment));
router.get('/tickets/:id/attachments/:attachmentId', asyncHandler(handleDownloadTicketAttachment));

router.get('/tickets/:id/comments', asyncHandler(handleListTicketComments));
router.post('/tickets/:id/comments', asyncHandler(handleCreateTicketComment));

router.patch('/tickets/:id/assign', asyncHandler(handleAssignTicket));
router.post('/tickets/:id/acknowledge', asyncHandler(handleAcknowledgeTicket));
router.patch('/tickets/:id/status', asyncHandler(handleUpdateTicketStatus));

router.get('/tickets/:id/tasks', asyncHandler(handleListTicketSubtasks));
router.post('/tickets/:id/tasks', asyncHandler(handleCreateTicketSubtask));
router.post('/tickets/:id/tasks/auto-decompose', asyncHandler(handleAutoDecomposeTicketSubtasks));
router.patch('/tickets/:id/tasks/:taskId', asyncHandler(handleUpdateTicketSubtask));

export default router;
