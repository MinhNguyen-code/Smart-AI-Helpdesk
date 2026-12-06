import { STAFF_ROLES } from '../constants/domainConstants.js';
import { db } from '../db/index.js';
import { fail } from '../errors/AppError.js';
import { authorizedChatQuery, chatReadPositions, conversationSummaryRows, insertChatMessage,
  listChatMessagesByChannel, listChatParticipants } from '../repositories/chatRepository.js';
import { displayName, redactSensitiveText } from '../utils/privacy.js';
import { findAuthorizedTicketById } from '../repositories/ticketRepository.js';

export function assertChatChannelAccess(user, channel) {
  if (!user || !['ADMIN', 'IT_AGENT', 'END_USER'].includes(user.role)) fail(403, 'Quyền truy cập chat không hợp lệ.');
  if (channel === 'IT_INTERNAL' && !STAFF_ROLES.includes(user.role)) {
    fail(403, 'Kênh chat nội bộ chỉ dành cho kỹ thuật viên và quản trị viên.');
  }
}
export async function assertChatPeer(user, channel, peerId, database = db, { sending = false } = {}) {
  assertChatChannelAccess(user, channel);
  if (!peerId) return null;
  if (peerId === user.id) fail(400, 'Hãy chọn người nhận khác.');
  const peer = await database('users').where({ id: peerId }).select('id', 'full_name', 'role', 'is_active').first();
  if (!peer) fail(404, 'Không tìm thấy người nhận.');
  if ((user.role === 'END_USER' || channel === 'IT_INTERNAL') && !STAFF_ROLES.includes(peer.role)) {
    fail(403, 'Bạn không có quyền mở hội thoại này.');
  }
  if (sending && !peer.is_active) fail(409, 'Người nhận hiện không hoạt động.', 'RECIPIENT_INACTIVE');
  return peer;
}
function presentMessage(row, userId, receipt) {
  return { ...row, sender_name: displayName(row.sender_name, `Thành viên #${row.sender_id}`),
    recipient_name: row.recipient_id ? displayName(row.recipient_name, `Thành viên #${row.recipient_id}`) : null,
    message: redactSensitiveText(row.message),
    ...(row.recipient_id && row.sender_id === userId ? { read: Boolean(receipt && receipt.last_message_id >= row.id) } : {}) };
}
export async function getChatChannelMessages(user, channel, database = db, peerId = 0, beforeId) {
  await assertChatPeer(user, channel, peerId, database);
  const rows = await listChatMessagesByChannel({ channel, user, peerId, beforeId, limit: 80 }, database);
  const receipt = peerId ? await chatReadPositions(peerId, database).where({ channel, peer_id: user.id }).first() : null;
  return [...rows].reverse().map(row => presentMessage(row, user.id, receipt));
}
export async function sendChatMessage(user, input, database = db) {
  await assertChatPeer(user, input.channel, input.recipient_id || 0, database, { sending: true });
  if (input.ticket_id && !await findAuthorizedTicketById(input.ticket_id, user, database)) fail(404, 'Ticket not found');
  const replay = async () => {
    if (!input.client_message_id) return null;
    const row = await database('chat_messages').where({ sender_id: user.id, client_message_id: input.client_message_id }).first();
    if (!row) return null;
    if (row.channel !== input.channel || Number(row.recipient_id || 0) !== Number(input.recipient_id || 0) || row.message !== input.message) {
      fail(409, 'Mã gửi tin đã được dùng cho nội dung khác.', 'MESSAGE_REPLAY_CONFLICT');
    }
    return (await listChatMessagesByChannel({ channel: input.channel, user, peerId: input.recipient_id || 0 }, database).where('m.id', row.id))[0];
  };
  let created = await replay();
  if (!created) {
    try { created = await insertChatMessage({ channel: input.channel, sender_id: user.id,
      recipient_id: input.recipient_id, ticket_id: input.ticket_id, message: input.message,
      ...(input.client_message_id ? { client_message_id: input.client_message_id } : {}) }, database); }
    catch (error) { if (error.code !== 'ER_DUP_ENTRY' || !(created = await replay())) throw error; }
  }
  return presentMessage(created, user.id, null);
}
export async function getChatDirectory(user, database = db) {
  assertChatChannelAccess(user, 'SUPPORT');
  const users = await listChatParticipants(database);
  return users.filter(item => item.id !== user.id && (user.role !== 'END_USER' || STAFF_ROLES.includes(item.role)))
    .map(item => ({ id: item.id, full_name: displayName(item.full_name, `Thành viên #${item.id}`), role: item.role }));
}
export async function getChatConversations(user, database = db) {
  const channels = ['SUPPORT', ...(STAFF_ROLES.includes(user.role) ? ['IT_INTERNAL'] : [])];
  const [directory, summaries] = await Promise.all([getChatDirectory(user, database), conversationSummaryRows(user, channels, database)]);
  const entries = channels.map(channel => ({ key: `${channel}:0`, channel, peer_id: 0,
    name: channel === 'SUPPORT' ? 'Kênh hỗ trợ chung' : 'Nội bộ đội IT', role: 'CHANNEL', is_active: true }));
  entries.push(...directory.map(person => ({ key: `SUPPORT:${person.id}`, channel: 'SUPPORT', peer_id: person.id,
    name: person.full_name, role: person.role, is_active: true })));
  for (const summary of summaries) {
    if (entries.some(item => item.channel === summary.channel && item.peer_id === Number(summary.peer_id))) continue;
    if (!summary.peer_id) continue;
    let peer;
    try { peer = await assertChatPeer(user, summary.channel, Number(summary.peer_id), database); }
    catch (error) { if ([403, 404].includes(error.statusCode)) continue; throw error; }
    entries.push({ key: `${summary.channel}:${peer.id}`, channel: summary.channel, peer_id: peer.id,
      name: displayName(peer.full_name, `Thành viên #${peer.id}`), role: peer.role, is_active: Boolean(peer.is_active) });
  }
  return entries.map(item => {
    const row = summaries.find(summary => summary.channel === item.channel && Number(summary.peer_id) === item.peer_id);
    return { ...item, unread: Number(row?.unread || 0), last_message_at: row?.last_message_at || null };
  });
}
export async function markChatRead(user, { channel, peerId, messageId }, database = db) {
  await assertChatPeer(user, channel, peerId, database);
  const message = await authorizedChatQuery({ channel, user, peerId }, database).where('m.id', messageId).first();
  if (!message) fail(404, 'Không tìm thấy tin nhắn trong hội thoại.');
  await database('chat_read_positions').insert({ user_id: user.id, channel, peer_id: peerId,
    last_message_id: messageId, read_at: new Date() }).onConflict(['user_id', 'channel', 'peer_id'])
    .merge({ last_message_id: database.raw('GREATEST(last_message_id, ?)', [messageId]), read_at: new Date() });
  return { updated: true };
}
