import { fail } from '../errors/AppError.js';
export const CONVERSATION_KINDS = ['TEAM_CHANNEL', 'DIRECT_MESSAGE', 'TICKET_SUPPORT'];
export function positiveId(value) { const n = Number(value); if (!Number.isSafeInteger(n) || n < 1) fail(400, 'Định danh không hợp lệ.', 'INVALID_INPUT'); return n; }
function only(body, keys) { if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !keys.includes(key))) fail(400, 'Trường dữ liệu không được phép.', 'INVALID_INPUT'); }
export function validateOpenConversation(body = {}) {
  only(body, ['kind', 'unit_id', 'peer_id', 'ticket_id']);
  const field = { TEAM_CHANNEL: 'unit_id', DIRECT_MESSAGE: 'peer_id', TICKET_SUPPORT: 'ticket_id' }[body.kind];
  if (!field || Object.keys(body).some(key => key !== 'kind' && key !== field)) fail(400, 'Loại hội thoại không hợp lệ.', 'INVALID_INPUT');
  return { kind: body.kind, [field]: positiveId(body[field]) };
}
export function validateConversationMessage(body = {}) {
  only(body, ['message', 'client_message_id']);
  if (typeof body.message !== 'string' || !body.message.trim() || body.message.trim().length > 2000
    || typeof body.client_message_id !== 'string' || !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(body.client_message_id)) fail(400, 'Nội dung tin nhắn hoặc mã gửi không hợp lệ.', 'INVALID_INPUT');
  return { message: body.message.trim(), client_message_id: body.client_message_id.toLowerCase() };
}
export function validateMessageCursor(query = {}) {
  const before = query.before_id === undefined ? undefined : positiveId(query.before_id);
  const after = query.after_id === undefined ? undefined : positiveId(query.after_id);
  if (before && after) fail(400, 'Chỉ dùng một hướng tải lịch sử.', 'INVALID_INPUT');
  return { before, after };
}
