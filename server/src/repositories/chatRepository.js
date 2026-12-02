import { db } from '../db/index.js';

export function listChatMessagesByChannel({ channel, user, limit = 80 }, client = db) {
  const query = client('chat_messages as m')
    .join('users as sender', 'sender.id', 'm.sender_id')
    .leftJoin('users as recipient', 'recipient.id', 'm.recipient_id')
    .where('m.channel', channel)
    .orderBy('m.id', 'desc')
    .limit(limit)
    .select(
      'm.id',
      'm.channel',
      'm.sender_id',
      'sender.full_name as sender_name',
      'sender.role as sender_role',
      'm.recipient_id',
      'recipient.full_name as recipient_name',
      'm.ticket_id',
      'm.message',
      'm.created_at'
    );

  if (channel === 'SUPPORT' && user.role === 'END_USER') {
    query.where(builder =>
      builder
        .whereNull('m.recipient_id')
        .orWhere('m.sender_id', user.id)
        .orWhere('m.recipient_id', user.id)
    );
  }

  return query;
}

export async function insertChatMessage(payload, client = db) {
  const [id] = await client('chat_messages').insert(payload);
  return client('chat_messages as m')
    .join('users as sender', 'sender.id', 'm.sender_id')
    .leftJoin('users as recipient', 'recipient.id', 'm.recipient_id')
    .where('m.id', id)
    .select(
      'm.id',
      'm.channel',
      'm.sender_id',
      'sender.full_name as sender_name',
      'sender.role as sender_role',
      'm.recipient_id',
      'recipient.full_name as recipient_name',
      'm.ticket_id',
      'm.message',
      'm.created_at'
    )
    .first();
}

export function listChatParticipants(client = db) {
  return client('users')
    .where({ is_active: true })
    .whereIn('role', ['IT_AGENT', 'ADMIN', 'END_USER'])
    .whereNot('email', 'like', '%@routing-test.example.invalid')
    .orderBy('role')
    .orderBy('full_name')
    .select('id', 'full_name', 'role');
}
