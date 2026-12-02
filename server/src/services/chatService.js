import { STAFF_ROLES } from '../constants/domainConstants.js';
import { db } from '../db/index.js';
import { fail } from '../errors/AppError.js';
import {
  insertChatMessage,
  listChatMessagesByChannel,
  listChatParticipants,
} from '../repositories/chatRepository.js';

export function assertChatChannelAccess(user, channel) {
  if (channel === 'IT_INTERNAL' && !STAFF_ROLES.includes(user.role)) {
    fail(403, 'Kênh chat nội bộ chỉ dành cho kỹ thuật viên và quản trị viên.');
  }
}

export async function getChatChannelMessages(user, channel, database = db) {
  assertChatChannelAccess(user, channel);
  const rows = await listChatMessagesByChannel({ channel, user, limit: 80 }, database);
  return [...rows].reverse();
}

export async function sendChatMessage(user, input, database = db) {
  assertChatChannelAccess(user, input.channel);
  return insertChatMessage(
    {
      channel: input.channel,
      sender_id: user.id,
      recipient_id: input.recipient_id,
      ticket_id: input.ticket_id,
      message: input.message,
    },
    database
  );
}

export async function getChatDirectory(user, database = db) {
  const users = await listChatParticipants(database);
  if (user.role === 'END_USER') {
    return users.filter(item => STAFF_ROLES.includes(item.role));
  }
  return users.filter(item => item.id !== user.id);
}
