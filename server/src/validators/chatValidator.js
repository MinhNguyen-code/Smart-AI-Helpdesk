import { fail } from '../errors/AppError.js';

export const CHAT_CHANNELS = ['SUPPORT', 'IT_INTERNAL'];

export function validateChatChannel(channel = 'SUPPORT') {
  if (!CHAT_CHANNELS.includes(channel)) {
    fail(400, 'Kênh chat không hợp lệ.', 'INVALID_INPUT');
  }
  return channel;
}

export function validateCreateChatMessageInput(body = {}) {
  const channel = validateChatChannel(body.channel || 'SUPPORT');
  const message = body.message;
  if (typeof message !== 'string' || !message.trim() || message.trim().length > 2000) {
    fail(400, 'Tin nhắn phải từ 1 đến 2000 ký tự.', 'INVALID_INPUT');
  }
  if (body.client_message_id !== undefined && (typeof body.client_message_id !== 'string'
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.client_message_id))) {
    fail(400, 'Mã gửi tin không hợp lệ.', 'INVALID_INPUT');
  }
  let recipientId = null;
  if (body.recipient_id !== undefined && body.recipient_id !== null && body.recipient_id !== '') {
    const parsed = Number(body.recipient_id);
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
      fail(400, 'Người nhận không hợp lệ.', 'INVALID_INPUT');
    }
    recipientId = parsed;
  }
  let ticketId = null;
  if (body.ticket_id !== undefined && body.ticket_id !== null && body.ticket_id !== '') {
    const parsed = Number(body.ticket_id);
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
      fail(400, 'Mã ticket không hợp lệ.', 'INVALID_INPUT');
    }
    ticketId = parsed;
  }
  return {
    channel,
    message: message.trim(),
    recipient_id: recipientId,
    ticket_id: ticketId,
    ...(body.client_message_id ? { client_message_id: body.client_message_id } : {}),
  };
}

export function validateChatQuery(query = {}) {
  const channel = validateChatChannel(query.channel || 'SUPPORT');
  const raw = query.peer_id;
  const peerId = raw === undefined || raw === '' || raw === null || raw === '0' ? 0 : Number(raw);
  if (!Number.isSafeInteger(peerId) || peerId < 0) fail(400, 'Hội thoại không hợp lệ.', 'INVALID_INPUT');
  const beforeId = query.before_id === undefined ? undefined : Number(query.before_id);
  if (beforeId !== undefined && (!Number.isSafeInteger(beforeId) || beforeId < 1)) fail(400, 'Mốc lịch sử không hợp lệ.', 'INVALID_INPUT');
  return { channel, peerId, ...(beforeId ? { beforeId } : {}) };
}
export function validateReadPosition(body = {}) {
  const conversation = validateChatQuery(body);
  const messageId = Number(body.last_message_id);
  if (!Number.isSafeInteger(messageId) || messageId < 1) fail(400, 'Mốc đã đọc không hợp lệ.', 'INVALID_INPUT');
  return { ...conversation, messageId };
}
