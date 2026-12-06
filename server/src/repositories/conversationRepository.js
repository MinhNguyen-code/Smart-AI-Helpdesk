import { db } from '../db/index.js';
export function visibleConversations(user, client = db) {
  return client('conversations as c')
    .leftJoin('tickets as t', 't.id', 'c.ticket_id').leftJoin('support_units as u', 'u.id', 'c.unit_id')
    .where(scope => {
      scope.where(branch => branch.where('c.kind', 'TICKET_SUPPORT').where(party => {
        party.where('t.reporter_id', user.id);
        if (['ADMIN', 'IT_AGENT'].includes(user.role)) party.orWhere('t.assignee_id', user.id);
      }));
      if (['ADMIN', 'IT_AGENT'].includes(user.role)) {
        scope.orWhere(branch => branch.where('c.kind', 'DIRECT_MESSAGE').where(pair => pair.where('c.user_low_id', user.id).orWhere('c.user_high_id', user.id)))
          .orWhere(branch => branch.where('c.kind', 'TEAM_CHANNEL').whereExists(client('support_unit_memberships as member').select(client.raw('1')).whereRaw('member.unit_id=c.unit_id').where('member.user_id', user.id)));
      }
    });
}
export function conversationDetailsQuery(user, client = db) {
  return visibleConversations(user, client)
    .leftJoin('users as low', 'low.id', 'c.user_low_id').leftJoin('users as high', 'high.id', 'c.user_high_id')
    .leftJoin('users as agent', 'agent.id', 't.assignee_id').leftJoin('users as reporter', 'reporter.id', 't.reporter_id')
    .select('c.*', 'u.name as unit_name', 'u.is_active as unit_active', 't.ticket_code', 't.title as ticket_title', 't.status as ticket_status', 't.reporter_id', 't.assignee_id',
      'low.full_name as low_name', 'high.full_name as high_name', 'low.role as low_role', 'high.role as high_role',
      'low.is_active as low_active', 'high.is_active as high_active', 'agent.full_name as agent_name', 'agent.is_active as agent_active', 'agent.role as agent_role', 'reporter.full_name as reporter_name');
}
export async function ensureConversation(identity, client = db) {
  await client('conversations').insert(identity).onConflict('identity_key').ignore();
  return client('conversations').where({ identity_key: identity.identity_key }).first();
}
export function listConversationMessages(id, { before, after, limit = 40 } = {}, client = db) {
  const query = client('conversation_messages as m').join('users as s', 's.id', 'm.sender_id')
    .where('m.conversation_id', id).select('m.id', 'm.conversation_id', 'm.sender_id', 'm.body as message', 'm.created_at', 's.full_name as sender_name', 's.role as sender_role');
  if (before) query.where('m.id', '<', before);
  if (after) query.where('m.id', '>', after);
  return query.orderBy('m.id', after ? 'asc' : 'desc').limit(limit);
}
