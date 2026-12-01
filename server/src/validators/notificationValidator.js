import { fail } from '../errors/AppError.js';

export function validateNotificationId(idParam) {
  const id = Number(idParam);
  if (!Number.isSafeInteger(id) || id < 1) {
    fail(400, 'Invalid notification');
  }
  return id;
}
