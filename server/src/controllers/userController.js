import {
  approveUser,
  listUsers,
  updateUserRoleAndStatus,
} from '../services/userService.js';
import {
  validateCreateUser,
  validateUpdateUser,
} from '../validators/userValidator.js';
import { validateAccessDecision } from '../validators/userValidator.js';
import { getAccessRequests, reviewAccessRequest } from '../services/accessRequestService.js';

export async function handleAccessRequests(req, res) { res.json(await getAccessRequests(req.user)); }
export async function handleAccessDecision(req, res) {
  res.json(await reviewAccessRequest(req.user, validateAccessDecision(req.params.id, req.body)));
}

export async function handleListUsers(req, res) {
  res.json(await listUsers());
}

export async function handleCreateUser(req, res) {
  const fields = validateCreateUser(req.body);
  const created = await approveUser(fields, req.adminUserId);
  res.status(201).json(created);
}

export async function handleUpdateUser(req, res) {
  const fields = validateUpdateUser(req.params.id, req.body, req.adminUserId);
  const updated = await updateUserRoleAndStatus(fields, req.adminUserId);
  res.json(updated);
}
