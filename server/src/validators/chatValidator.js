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
  };
}
