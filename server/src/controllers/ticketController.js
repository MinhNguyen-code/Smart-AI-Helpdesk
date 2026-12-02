import { routingEnabled } from '../policies/routingPolicy.js';
import {
  acknowledgeTicketForUser,
  addTicketCommentForUser,
  assignTicketForUser,
  createTicketForUser,
  findSimilarTicketsForUser,
  getActiveAgentsForStaff,
  getActiveCategories,
  getTicketCommentsForUser,
  getTicketDetailForUser,
  listTicketsForUser,
  updateTicketStatusForUser,
} from '../services/ticketService.js';
import {
  ticketListOptions,
  validateAssignTicketInput,
  validateCreateCommentInput,
  validateCreateTicketInput,
  validateSimilarTicketQuery,
  validateTicketRoutingStatusFilter,
  validateTicketStatusFilter,
  validateVersionedTicketInput,
} from '../validators/ticketValidator.js';

export async function handleListCategories(req, res) {
  res.json(await getActiveCategories());
}

export async function handleListAgents(req, res) {
  res.json(await getActiveAgentsForStaff(req.user));
}

export async function handleFindSimilarTickets(req, res) {
  const query = validateSimilarTicketQuery(req.query);
  res.json(await findSimilarTicketsForUser(req.user, query));
}

export async function handleListTickets(req, res) {
  const options = ticketListOptions(req.query);
  const status = validateTicketStatusFilter(req.query.status);
  const routingStatus = validateTicketRoutingStatusFilter(req.query.routing_status, routingEnabled());
  const result = await listTicketsForUser(req.user, options, {
    status,
    routing_status: routingStatus,
  });
  res.json(result);
}

export async function handleCreateTicket(req, res) {
  const input = validateCreateTicketInput(req.body, routingEnabled());
  const ticket = await createTicketForUser(req.user, input);
  res.status(ticket?._replayed ? 200 : 201).json(ticket);
}

export async function handleGetTicketDetail(req, res) {
  const detail = await getTicketDetailForUser(req.user, req.params.id);
  res.json(detail);
}

export async function handleListTicketComments(req, res) {
  const comments = await getTicketCommentsForUser(req.user, req.params.id);
  res.json(comments);
}

export async function handleCreateTicketComment(req, res) {
  const input = validateCreateCommentInput(req.body);
  const comment = await addTicketCommentForUser(req.user, req.params.id, input);
  res.status(201).json(comment);
}

export async function handleAssignTicket(req, res) {
  const input = validateAssignTicketInput(req.body);
  const ticket = await assignTicketForUser(req.user, req.params.id, input);
  res.json(ticket);
}

export async function handleAcknowledgeTicket(req, res) {
  const input = validateVersionedTicketInput(req.body);
  const ticket = await acknowledgeTicketForUser(req.user, req.params.id, input);
  res.json(ticket);
}

export async function handleUpdateTicketStatus(req, res) {
  const input = validateVersionedTicketInput(req.body);
  const ticket = await updateTicketStatusForUser(req.user, req.params.id, input);
  res.json(ticket);
}
