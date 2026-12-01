import { TICKET_STATUSES } from '../constants/domainConstants.js';
import { AppError } from '../errors/AppError.js';

function failSubtask(statusCode, code, message) {
  throw new AppError(statusCode, message, code);
}

export function validateCreateSubtaskInput(body = {}) {
  const unitId = body.unit_id;
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description =
    body.description === undefined || body.description === null
      ? null
      : typeof body.description === 'string'
        ? body.description.trim()
        : undefined;
  const assigneeId = body.assignee_id === undefined ? undefined : body.assignee_id;

  if (
    !Number.isSafeInteger(unitId) ||
    unitId < 1 ||
    !title ||
    title.length > 255 ||
    description === undefined ||
    (description !== null && description.length > 5000) ||
    (assigneeId !== undefined && assigneeId !== null && (!Number.isSafeInteger(assigneeId) || assigneeId < 1))
  ) {
    failSubtask(400, 'INVALID_INPUT', 'Thông tin nhiệm vụ phối hợp không hợp lệ.');
  }

  return {
    unit_id: unitId,
    title,
    description,
    assignee_id: assigneeId,
  };
}

export function validateUpdateSubtaskInput(taskIdParam, body = {}) {
  const taskId = Number(taskIdParam);
  const version = body.version;
  const status = body.status;
  const assigneeId = body.assignee_id;

  if (
    !Number.isSafeInteger(taskId) ||
    taskId < 1 ||
    !Number.isSafeInteger(version) ||
    version < 1 ||
    (status === undefined && assigneeId === undefined) ||
    (status !== undefined && !TICKET_STATUSES.includes(status)) ||
    (assigneeId !== undefined && assigneeId !== null && (!Number.isSafeInteger(assigneeId) || assigneeId < 1))
  ) {
    failSubtask(400, 'INVALID_INPUT', 'Cập nhật nhiệm vụ phối hợp không hợp lệ.');
  }

  return {
    taskId,
    version,
    ...(status !== undefined ? { status } : {}),
    ...(assigneeId !== undefined ? { assignee_id: assigneeId } : {}),
  };
}
