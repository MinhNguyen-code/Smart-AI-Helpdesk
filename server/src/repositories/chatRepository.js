import { db } from '../db/index.js';

export function authorizedChatQuery({ channel, user, peerId }, client = db) {
  const query = client('chat_messages as m').where('m.channel', channel);
  // Every role, including ADMIN, sees a DM only as sender or recipient.
  if (peerId > 0) query.where(pair => pair
    .where(direction => direction.where('m.sender_id', user.id).where('m.recipient_id', peerId))
    .orWhere(direction => direction.where('m.sender_id', peerId).where('m.recipient_id', user.id)));
  else if (peerId === 0) query.whereNull('m.recipient_id');
  else query.where(visible => visible.whereNull('m.recipient_id').orWhere('m.sender_id', user.id).orWhere('m.recipient_id', user.id));
  return query;
}
export function listChatMessagesByChannel({ channel, user, peerId, beforeId, limit = 80 }, client = db) {
  const query = authorizedChatQuery({ channel, user, peerId }, client);
  if (beforeId) query.where('m.id', '<', beforeId);
  return query
    .join('users as sender', 'sender.id', 'm.sender_id')
    .leftJoin('users as recipient', 'recipient.id', 'm.recipient_id')
    .orderBy('m.id', 'desc').limit(limit)
    .select('m.id', 'm.channel', 'm.sender_id', 'sender.full_name as sender_name', 'sender.role as sender_role',
      'm.recipient_id', 'recipient.full_name as recipient_name', 'm.ticket_id', 'm.message', 'm.created_at');
}
export async function insertChatMessage(payload, client = db) {
  const [id] = await client('chat_messages').insert(payload);
  return (await listChatMessagesByChannel({ channel: payload.channel, user: { id: payload.sender_id },
    peerId: payload.recipient_id || 0, limit: 1 }, client).where('m.id', id))[0];
}
export function listChatParticipants(client = db) {
  return client('users').where({ is_active: true })
    .whereIn('role', ['IT_AGENT', 'ADMIN', 'END_USER'])
    .whereNot('email', 'like', '%@routing-test.example.invalid')
    .orderBy('role').orderBy('full_name').limit(100).select('id', 'full_name', 'role');
}
export const chatReadPositions = (userId, client = db) => client('chat_read_positions').where({ user_id: userId });
export function conversationSummaryRows(user, channels, client = db) {
  const peer = 'CASE WHEN m.recipient_id IS NULL THEN 0 WHEN m.sender_id = ? THEN m.recipient_id ELSE m.sender_id END';
  return client('chat_messages as m').whereIn('m.channel', channels)
    .where(visible => visible.whereNull('m.recipient_id').orWhere('m.sender_id', user.id).orWhere('m.recipient_id', user.id))
    .leftJoin('chat_read_positions as r', function () {
      this.on('r.channel', '=', 'm.channel').andOn('r.user_id', '=', client.raw('?', [user.id]))
        .andOn('r.peer_id', '=', client.raw(peer, [user.id]));
    })
    .select('m.channel').select(client.raw(`${peer} AS peer_id`, [user.id]))
    .max('m.id as last_message_id').max('m.created_at as last_message_at')
    .select(client.raw('SUM(CASE WHEN m.sender_id <> ? AND m.id > COALESCE(r.last_message_id,0) THEN 1 ELSE 0 END) AS unread', [user.id]))
    .groupBy('m.channel').groupByRaw(peer, [user.id]);
}
