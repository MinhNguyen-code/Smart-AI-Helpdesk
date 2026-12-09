import { db } from '../db/index.js';
import { fail } from '../errors/AppError.js';
import { conversationDetailsQuery, ensureConversation, listConversationMessages, visibleConversations } from '../repositories/conversationRepository.js';
import { displayName, redactSensitiveText } from '../utils/privacy.js';
import { insertAuditLog } from '../repositories/auditRepository.js';
import { assertAdminForWrite } from './userService.js';
const staff = user => ['ADMIN', 'IT_AGENT'].includes(user?.role);
async function conversationTransaction(database,work){
  for(let attempt=0;;attempt++){
    try{return await database.transaction(work);}catch(error){
      if(attempt>=2||!['ER_LOCK_DEADLOCK','ER_LOCK_WAIT_TIMEOUT'].includes(error.code))throw error;
      await new Promise(resolve=>setTimeout(resolve,25*(attempt+1)));
    }
  }
}
function present(row, user) {
  const dmPeer = row.user_low_id === user.id ? 'high' : 'low';
  const other = row.reporter_id === user.id ? row.agent_name : row.reporter_name;
  const dmCanSend = row.low_active && row.high_active && ['ADMIN','IT_AGENT'].includes(row.low_role) && ['ADMIN','IT_AGENT'].includes(row.high_role);
  const ticketCanSend = row.assignee_id && row.agent_active && ['IT_AGENT','ADMIN'].includes(row.agent_role) && !['RESOLVED','CLOSED'].includes(row.ticket_status);
  return { id: row.id, key: `conversation:${row.id}`, kind: row.kind,
    name: row.kind === 'TEAM_CHANNEL' ? row.unit_name : row.kind === 'DIRECT_MESSAGE' ? displayName(row[`${dmPeer}_name`]) : `${displayName(other, 'Chờ kỹ thuật viên')} · Yêu cầu #${row.ticket_id}`,
    role: row.kind === 'TEAM_CHANNEL' ? 'CHANNEL' : row.kind === 'DIRECT_MESSAGE' ? row[`${dmPeer}_role`] : row.reporter_id === user.id ? 'IT_AGENT' : 'END_USER',
    unit_id: row.unit_id, ticket_id: row.ticket_id, ticket_code: row.ticket_code, ticket_title: redactSensitiveText(row.ticket_title || ''), ticket_status: row.ticket_status,
    assignee_name: displayName(row.agent_name, 'Chờ kỹ thuật viên tiếp nhận'),
    is_archived: Boolean(row.is_archived), can_send: !row.is_archived && Boolean(row.kind === 'TEAM_CHANNEL' ? row.unit_active : row.kind === 'DIRECT_MESSAGE' ? dmCanSend : ticketCanSend),
    unread: Number(row.unread || 0), last_message_id: Number(row.last_message_id || 0), updated_at: row.updated_at };
}
export async function authorizedConversation(user, id, database = db, { lock = false } = {}) {
  // Lock canonical authorization rows while sending. Reassignment/removal/account locking cannot race a write.
  if (lock) {
    const current = await database('users').where({ id: user.id, is_active: true }).forShare().first();
    if (!current || current.role !== user.role) fail(401, 'Quyền tài khoản đã thay đổi.');
    // Locking reads precede the first MVCC snapshot. A handoff committed while waiting on the ticket must be seen.
    const basic = await database('conversations').where({ id }).forUpdate().first();
    if (!basic) fail(404, 'Không tìm thấy hội thoại.');
    let ticket;
    if (basic.ticket_id) ticket=await database('tickets').where({ id: basic.ticket_id }).forUpdate().first();
    if (basic.unit_id) await database('support_unit_memberships').where({ unit_id: basic.unit_id, user_id: user.id }).forShare();
    const peers=basic.kind==='DIRECT_MESSAGE'?[basic.user_low_id,basic.user_high_id]:ticket?[ticket.reporter_id,ticket.assignee_id]:[];
    if(peers.filter(Boolean).length)await database('users').whereIn('id',peers.filter(Boolean)).orderBy('id').forShare();
  }
  const row = await conversationDetailsQuery(user, database).where('c.id', id).first();
  if (!row) fail(404, 'Không tìm thấy hội thoại.');
  return row;
}
export async function openConversation(user, input, database = db) {
  const identity = { kind: input.kind };
  if (input.kind === 'DIRECT_MESSAGE') {
    if (!staff(user) || input.peer_id === user.id) fail(403, 'Chỉ nhân viên được phép nhắn riêng với đồng nghiệp.');
    const peer = await database('users').where({ id: input.peer_id, is_active: true }).first();
    if (!peer || !staff(peer)) fail(404, 'Không tìm thấy đồng nghiệp được phép liên hệ.');
    const pair = [user.id, peer.id].sort((a,b) => a-b);
    Object.assign(identity, { identity_key: `dm:${pair[0]}:${pair[1]}`, user_low_id: pair[0], user_high_id: pair[1] });
  } else if (input.kind === 'TEAM_CHANNEL') {
    if (!staff(user) || !await database('support_unit_memberships').where({ unit_id: input.unit_id, user_id: user.id }).first()) fail(404, 'Bạn không thuộc đội hỗ trợ này.');
    Object.assign(identity, { identity_key: `team:${input.unit_id}`, unit_id: input.unit_id });
  } else {
    const ticket = await database('tickets').where({ id: input.ticket_id }).first();
    if (!ticket || (ticket.reporter_id !== user.id && !(staff(user) && ticket.assignee_id === user.id))) fail(404, 'Không tìm thấy yêu cầu hỗ trợ.');
    Object.assign(identity, { identity_key: `ticket:${ticket.id}`, ticket_id: ticket.id });
  }
  const row = await ensureConversation(identity, database);
  return present(await authorizedConversation(user, row.id, database), user);
}
export async function listConversations(user, database = db) {
  const items = await conversationDetailsQuery(user, database)
    .leftJoin('conversation_reads as r', function () { this.on('r.conversation_id','=','c.id').andOn('r.user_id','=',database.raw('?', [user.id])); })
    .select(database.raw('(SELECT COUNT(*) FROM conversation_messages m WHERE m.conversation_id=c.id AND m.id>COALESCE(r.last_message_id,0) AND m.sender_id<>?) AS unread', [user.id]))
    .select(database.raw('(SELECT MAX(m.id) FROM conversation_messages m WHERE m.conversation_id=c.id) AS last_message_id'))
    .orderBy('c.updated_at','desc').orderBy('c.id','desc').limit(60);
  const suggestionsQuery = database('tickets as t').leftJoin('conversations as c','c.ticket_id','t.id')
    .leftJoin('users as a','a.id','t.assignee_id').leftJoin('users as r','r.id','t.reporter_id')
    .whereNull('c.id').where(q => { q.where('t.reporter_id',user.id); if(staff(user)) q.orWhere('t.assignee_id',user.id); })
    .select('t.id','t.ticket_code','t.title','t.status','t.assignee_id','t.reporter_id','a.full_name as assignee_name','r.full_name as reporter_name').orderBy('t.updated_at','desc').limit(30);
  const [tickets, teams] = await Promise.all([suggestionsQuery, staff(user) ? database('support_unit_memberships as member').join('support_units as u','u.id','member.unit_id')
    .leftJoin('conversations as c','c.unit_id','u.id').where({ 'member.user_id':user.id }).whereNull('c.id').select('u.id','u.name').limit(60) : []]);
  return { items: items.map(row => present(row,user)),
    suggested: [...tickets.map(t => {
      const reporter=t.reporter_id===user.id;
      const participant=reporter?displayName(t.assignee_name,'Chờ kỹ thuật viên'):displayName(t.reporter_name,'Người gửi');
      return { key:`ticket:${t.id}`, kind:'TICKET_SUPPORT', name:`${t.ticket_code} · ${participant}`, ticket_id:t.id, ticket_code:t.ticket_code, ticket_title:redactSensitiveText(t.title), ticket_status:t.status,
        role:reporter?'IT_AGENT':'END_USER', can_send:false, unread:0, open:{ kind:'TICKET_SUPPORT',ticket_id:t.id } };
    }),
      ...teams.map(team => ({ key:`team:${team.id}`,kind:'TEAM_CHANNEL',name:team.name,role:'CHANNEL',unread:0,open:{kind:'TEAM_CHANNEL',unit_id:team.id} }))] };
}
export async function conversationDetail(user, id, database = db) {
  const row = await authorizedConversation(user,id,database);
  let members;
  if (row.kind === 'TEAM_CHANNEL') members = await database('support_unit_memberships as m').join('users as u','u.id','m.user_id').where({ 'm.unit_id':row.unit_id,'u.is_active':true }).whereIn('u.role',['ADMIN','IT_AGENT']).select('u.id','u.full_name','u.role').limit(100);
  else members = await database('users').whereIn('id',row.kind==='DIRECT_MESSAGE' ? [row.user_low_id,row.user_high_id] : [row.reporter_id,row.assignee_id].filter(Boolean)).select('id','full_name','role');
  const peer = row.kind==='DIRECT_MESSAGE' ? (row.user_low_id===user.id?row.user_high_id:row.user_low_id)
    : row.kind==='TICKET_SUPPORT' ? (row.reporter_id===user.id?row.assignee_id:row.reporter_id) : null;
  const read = peer ? await database('conversation_reads').where({conversation_id:id,user_id:peer}).first() : null;
  return { ...present(row,user), peer_read_id:Number(read?.last_message_id||0), members:members.map(person=>({...person,full_name:displayName(person.full_name)})) };
}
export async function getConversationMessages(user, id, cursor, database = db) {
  const row = await authorizedConversation(user,id,database);
  const rows = await listConversationMessages(id,{...cursor,limit:41},database); const hasMore=rows.length>40;
  const page = rows.slice(0,40); if(!cursor.after) page.reverse();
  const peer = row.kind==='DIRECT_MESSAGE' ? (row.user_low_id===user.id ? row.user_high_id:row.user_low_id)
    : row.kind==='TICKET_SUPPORT' ? (row.reporter_id===user.id ? row.assignee_id:row.reporter_id) : null;
  const receipt = peer ? await database('conversation_reads').where({ conversation_id:id,user_id:peer }).first() : null;
  return { items:page.map(message=>({...message,sender_name:displayName(message.sender_name),message:redactSensitiveText(message.message),
    ...(peer && message.sender_id===user.id ? {read:Boolean(receipt && receipt.last_message_id>=message.id)} : {})})), has_more:hasMore };
}
export async function sendConversationMessage(user,id,input,database=db) {
  return conversationTransaction(database,async trx=>{
    const row=await authorizedConversation(user,id,trx,{lock:true});
    if(!present(row,user).can_send) fail(409,'Hội thoại chỉ đọc hoặc đang chờ kỹ thuật viên tiếp nhận.','CONVERSATION_READ_ONLY');
    await trx('conversations').where({id}).forUpdate().first();
    const replay=await trx('conversation_messages').where({sender_id:user.id,client_message_id:input.client_message_id}).forUpdate().first();
    if(replay){ if(replay.conversation_id!==id || replay.body!==input.message) fail(409,'Mã gửi tin đã được sử dụng.','MESSAGE_REPLAY_CONFLICT');
      return {...replay,message:redactSensitiveText(replay.body),body:undefined,sender_name:displayName(user.full_name),sender_role:user.role}; }
    const [messageId]=await trx('conversation_messages').insert({conversation_id:id,sender_id:user.id,body:input.message,client_message_id:input.client_message_id});
    await trx('conversations').where({id}).update({updated_at:new Date()});
    let recipientIds;
    if(row.kind==='TEAM_CHANNEL') recipientIds=await trx('support_unit_memberships as member').join('users as u','u.id','member.user_id').where({'member.unit_id':row.unit_id,'u.is_active':true}).whereIn('u.role',['ADMIN','IT_AGENT']).pluck('u.id');
    else recipientIds=row.kind==='DIRECT_MESSAGE'?[row.user_low_id,row.user_high_id]:[row.reporter_id,row.assignee_id];
    const recipients=[...new Set(recipientIds)].filter(value=>value && value!==user.id);
    if(recipients.length) await trx('notifications').insert(recipients.map(recipient=>({recipient_id:recipient,ticket_id:row.ticket_id,conversation_id:id,conversation_message_id:messageId,
      notification_type:'CHAT_MESSAGE',title:'Có tin nhắn mới',message:'Mở hội thoại được cấp quyền để xem phản hồi.',deduplication_key:`chat:${messageId}:${recipient}`})));
    return (await getConversationMessages(user,id,{after:messageId-1 || undefined},trx)).items.find(message=>message.id===messageId);
  });
}
export async function readConversation(user,id,messageId,database=db) {
  return conversationTransaction(database,async trx=>{
    await authorizedConversation(user,id,trx,{lock:true});
    if(!await trx('conversation_messages').where({id:messageId,conversation_id:id}).first()) fail(404,'Không tìm thấy tin nhắn trong hội thoại.');
    await trx('conversation_reads').insert({conversation_id:id,user_id:user.id,last_message_id:messageId,read_at:new Date()}).onConflict(['conversation_id','user_id']).merge({last_message_id:trx.raw('GREATEST(last_message_id, ?)',[messageId]),read_at:new Date()});
    await trx('notifications').where({recipient_id:user.id,conversation_id:id}).where('conversation_message_id','<=',messageId).update({is_read:true});
    return {updated:true};
  });
}
export async function colleagueDirectory(user,database=db) {
  if(!staff(user)) fail(403,'Người dùng chỉ trao đổi qua ticket của mình.');
  const rows=await database('users').where({is_active:true}).whereIn('role',['ADMIN','IT_AGENT']).whereNot('id',user.id).select('id','full_name','role').orderBy('full_name').limit(100);
  return rows.map(person=>({...person,full_name:displayName(person.full_name)}));
}
export async function manageTeamChannel(user,id,isArchived,database=db) {
  return database.transaction(async trx=>{
    await assertAdminForWrite(user.id,trx);
    const row=await trx('conversations').where({id,kind:'TEAM_CHANNEL'}).forUpdate().first(); if(!row) fail(404,'Không tìm thấy kênh đội.');
    await trx('conversations').where({id}).update({is_archived:isArchived,updated_at:new Date()});
    await insertAuditLog({actor_id:user.id,action:isArchived?'CHANNEL_ARCHIVED':'CHANNEL_RESTORED',entity_type:'conversation',entity_id:String(id),safe_metadata:{unit_id:row.unit_id}},trx);
    return {id,is_archived:isArchived};
  });
}
export async function channelManagementList(user,database=db){
  if(user.role!=='ADMIN')fail(403,'Admin required');
  return database('support_units as u').leftJoin('conversations as c','c.unit_id','u.id').select('c.id','u.id as unit_id','u.name','u.is_active','c.is_archived').orderBy('u.name');
}
export async function createTeamChannel(user,unitId,database=db){
  return database.transaction(async trx=>{
    await assertAdminForWrite(user.id,trx);
    if(!await trx('support_units').where({id:unitId}).forShare().first())fail(404,'Đội hỗ trợ không tồn tại.');
    const channel=await ensureConversation({kind:'TEAM_CHANNEL',identity_key:`team:${unitId}`,unit_id:unitId},trx);
    await insertAuditLog({actor_id:user.id,action:'CHANNEL_CREATED_OR_CONFIRMED',entity_type:'conversation',entity_id:String(channel.id),safe_metadata:{unit_id:unitId}},trx);
    return{id:channel.id,unit_id:unitId,is_archived:Boolean(channel.is_archived)};
  });
}
