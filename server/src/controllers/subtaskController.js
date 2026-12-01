import {
  autoDecomposeTicketSubtasks,
  createTicketSubtaskForUser,
  getTicketSubtasksForUser,
  updateTicketSubtaskForUser,
} from '../services/subtaskService.js';
import {
  validateCreateSubtaskInput,
  validateUpdateSubtaskInput,
} from '../validators/subtaskValidator.js';

export async function handleListTicketSubtasks(req, res) {
  res.json(await getTicketSubtasksForUser(req.user, req.params.id));
}

export async function handleCreateTicketSubtask(req, res) {
  const input = validateCreateSubtaskInput(req.body);
  const task = await createTicketSubtaskForUser(req.user, req.params.id, input);
  res.status(201).json(task);
}

export async function handleUpdateTicketSubtask(req, res) {
  const input = validateUpdateSubtaskInput(req.params.taskId, req.body);
  const task = await updateTicketSubtaskForUser(req.user, req.params.id, input);
  res.json(task);
}

export async function handleAutoDecomposeTicketSubtasks(req, res) {
  const result = await autoDecomposeTicketSubtasks(req.user, req.params.id);
  res.status(201).json(result);
}
