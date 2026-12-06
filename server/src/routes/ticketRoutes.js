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
import {copilotContextOptions} from '../services/copilotContextService.js';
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
import { getOwnSupportPortal, getAgentWorkspace, ticketFilterChoices, exportAuthorizedTickets } from '../services/ticketViewsService.js';
import { ticketListOptions, validateTicketStatusFilter, validateTicketRoutingStatusFilter } from '../validators/ticketValidator.js';
import { routingEnabled } from '../policies/routingPolicy.js';
import {getTicketWork,saveTicketWork,addWorkEntry} from '../services/ticketWorkService.js';
import {validateWorkInput,validateWorkEntry} from '../validators/ticketWorkValidator.js';

const router = Router();

router.use(['/tickets', '/categories', '/agents', '/triage', '/copilot', '/portal', '/workspace'], requireAuth, requireActiveUser);
router.get('/workspace',asyncHandler(async(req,res)=>res.json(await getAgentWorkspace(req.user))));
router.get('/portal', asyncHandler(async (req,res)=>res.json(await getOwnSupportPortal(req.user))));
router.get('/tickets/filter-options', asyncHandler(async(req,res)=>res.json(await ticketFilterChoices(req.user))));
router.get('/tickets/export.csv', asyncHandler(async(req,res)=>{
  const options=ticketListOptions(req.query);
  const filters={status:validateTicketStatusFilter(req.query.status),routing_status:validateTicketRoutingStatusFilter(req.query.routing_status,routingEnabled())};
  res.set('Content-Type','text/csv; charset=utf-8').set('Content-Disposition','attachment; filename="helpdesk-tickets.csv"')
    .send(await exportAuthorizedTickets(req.user,options,filters));
}));

router.post('/triage/simulate', asyncHandler(handleSimulateTicketTriage));
router.post('/copilot/ask', asyncHandler(handleAskCopilot));
router.get('/copilot/context-options',asyncHandler(async(req,res)=>res.json(await copilotContextOptions(req.user,req.query))));
router.get('/categories', asyncHandler(handleListCategories));
router.get('/agents', asyncHandler(handleListAgents));

router.get('/tickets', asyncHandler(handleListTickets));
router.get('/tickets/similar', asyncHandler(handleFindSimilarTickets));
router.post('/tickets', asyncHandler(handleCreateTicket));
router.get('/tickets/:id', asyncHandler(handleGetTicketDetail));
router.get('/tickets/:id/work',asyncHandler(async(req,res)=>res.json(await getTicketWork(req.user,req.params.id,req.query))));
router.put('/tickets/:id/work',asyncHandler(async(req,res)=>res.json(await saveTicketWork(req.user,req.params.id,validateWorkInput(req.body)))));
router.post('/tickets/:id/work/entries',asyncHandler(async(req,res)=>res.status(201).json(await addWorkEntry(req.user,req.params.id,validateWorkEntry(req.body)))));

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
