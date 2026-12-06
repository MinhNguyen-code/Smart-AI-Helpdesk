import { USER_ROLES } from '../constants/domainConstants.js';
import { fail } from '../errors/AppError.js';

export function validateCreateUser(body = {}) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const role = body.role ?? 'END_USER';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255 || !USER_ROLES.includes(role)) {
    fail(400, 'Invalid user fields');
  }
  return { email, role };
}

export function validateUpdateUser(idParam, body = {}, adminUserId) {
  const id = Number(idParam);
  if (
    !Number.isSafeInteger(id) ||
    id < 1 ||
    id === adminUserId ||
    !USER_ROLES.includes(body.role) ||
    typeof body.is_active !== 'boolean'
  ) {
    fail(400, 'Invalid user change');
  }
  return { id, role: body.role, is_active: body.is_active };
}

export function validateAccessDecision(idParam, body = {}) {
  const id = Number(idParam);
  if (!Number.isSafeInteger(id) || id < 1 || !['APPROVE', 'REJECT'].includes(body.decision)
    || !Number.isSafeInteger(body.version) || body.version < 1
    || Object.keys(body).some(key => !['decision', 'version'].includes(key))) fail(400, 'Invalid access decision');
  return { id, decision: body.decision, version: body.version };
}
