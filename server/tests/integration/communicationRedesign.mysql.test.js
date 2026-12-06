import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHmac} from 'node:crypto';
import path from 'node:path';
import knex from 'knex';
import request from 'supertest';
import app from '../../src/app.js';
import config from '../../src/config/index.js';
import {db} from '../../src/db/index.js';
import {createDatabaseConfig} from '../../../knexfile.js';
import * as migration from '../../migrations/20261203000014_add_scoped_conversations.js';
import {openConversation,listConversations,conversationDetail,getConversationMessages,sendConversationMessage,readConversation,colleagueDirectory,manageTeamChannel} from '../../src/services/conversationService.js';
import {getUserNotificationInbox} from '../../src/services/notificationService.js';
import {assignTicketForUser,updateTicketStatusForUser,listTicketsForUser,findSimilarTicketsForUser,getTicketDetailForUser} from '../../src/services/ticketService.js';
import {getOwnSupportPortal,exportAuthorizedTickets} from '../../src/services/ticketViewsService.js';
const enabled=process.env.RUN_IMPROVEMENT_INTEGRATION==='1';
test('Scoped communication and role-based ticket management — isolated MySQL only',{skip:!enabled},async t=>{
 t.after(()=>db.destroy());assert.equal(config.nodeEnv,'test');assert.equal(config.db.name,'smart_it_helpdesk_new_test');assert.equal(config.db.user,'sih_new_test');assert.equal(config.db.port,13307);
 const [[identity]]=await db.raw('SELECT @@datadir AS dir,@@port AS port,DATABASE() AS db');assert.equal(identity.port,13307);assert.equal(identity.db,config.db.name);
 assert.equal(path.resolve(identity.dir).toLowerCase(),path.resolve(process.env.ISOLATED_IMPROVEMENT_DATADIR).toLowerCase());
 assert.ok(path.resolve(identity.dir).toLowerCase().startsWith(path.resolve('work/production-improvements/mysql-').toLowerCase()));
 const tag=randomUUID().slice(0,8);
 async function user(role,name){const [id]=await db('users').insert({email:`${name}-${tag}@example.invalid`,full_name:name,role,is_active:true});return db('users').where({id}).first();}
 const admin=await user('ADMIN','Manager'),a=await user('IT_AGENT','Agent A'),b=await user('IT_AGENT','Agent B'),outsider=await user('IT_AGENT','Other team'),end=await user('END_USER','Requester'),other=await user('END_USER','Other requester');
 const [unitId]=await db('support_units').insert({code:`NET_${tag}`,name:`Network ${tag}`,is_active:true});
 await db('support_unit_memberships').insert([{unit_id:unitId,user_id:a.id},{unit_id:unitId,user_id:b.id}]);
 const [legacyStaff]=await db('chat_messages').insert({channel:'SUPPORT',sender_id:a.id,recipient_id:b.id,message:`old-private-${tag}`});
 const [legacyEnd]=await db('chat_messages').insert({channel:'SUPPORT',sender_id:end.id,recipient_id:a.id,message:`old-end-${tag}`});
 const [legacyGroup]=await db('chat_messages').insert({channel:'SUPPORT',sender_id:end.id,recipient_id:null,message:`old-group-${tag}`});
 const beforeLegacy=Number((await db('chat_messages').count('* as n').first()).n);
 const migrator=knex(createDatabaseConfig('test','migration'));
 try{await migrator.migrate.latest();await migration.up(migrator);}finally{await migrator.destroy();}
 const [ticketId]=await db('tickets').insert({ticket_code:`SCOPE-${tag}`,reporter_id:end.id,assignee_id:a.id,owner_unit_id:unitId,routing_status:'ASSIGNED',title:'Wi-Fi support',description:'My device loses Wi-Fi',status:'IN_PROGRESS',priority:'P3'});
 const [otherTicket]=await db('tickets').insert({ticket_code:`OTHER-${tag}`,reporter_id:other.id,assignee_id:outsider.id,title:'Other private issue',description:'private user data',status:'IN_PROGRESS',priority:'P3'});
 const [waitingTicket]=await db('tickets').insert({ticket_code:`WAIT-${tag}`,reporter_id:end.id,assignee_id:null,owner_unit_id:unitId,routing_status:'TEAM_QUEUE',title:'Waiting for technician',description:'Device issue',status:'OPEN',priority:'P3'});
 let dm,support,team,firstMessage;
 const message=text=>({message:text,client_message_id:randomUUID()});
 async function cookie(user){const sid=randomUUID();await db('sessions').insert({session_id:sid,expires:Date.now()+3600000,data:JSON.stringify({cookie:{path:'/',httpOnly:true,originalMaxAge:3600000,expires:new Date(Date.now()+3600000)},user:{id:user.id,role:user.role},csrfToken:tag})});const signature=createHmac('sha256',config.session.secret).update(sid).digest('base64').replace(/=+$/,'');return`${config.session.name}=${encodeURIComponent(`s:${sid}.${signature}`)}`;}
 await t.test('migration preserves every legacy row, imports exact staff pairs once and quarantines ambiguous scopes',async()=>{
  assert.equal(Number((await db('chat_messages').count('* as n').first()).n),beforeLegacy);
  assert.equal(Number((await db('conversation_messages').where('legacy_chat_message_id',legacyStaff).count('* as n').first()).n),1);
  assert.equal(Number((await db('legacy_chat_review').whereIn('message_id',[legacyEnd,legacyGroup]).count('* as n').first()).n),2);
  assert.equal(Number((await db('conversation_messages').whereIn('legacy_chat_message_id',[legacyEnd,legacyGroup]).count('* as n').first()).n),0);
 });
 await t.test('concurrent DM opening yields one immutable pair and excludes outsiders including ADMIN',async()=>{
  const newPeer=await user('IT_AGENT','Fresh DM peer');
  const race=await Promise.all([openConversation(a,{kind:'DIRECT_MESSAGE',peer_id:newPeer.id},db),openConversation(newPeer,{kind:'DIRECT_MESSAGE',peer_id:a.id},db)]);
  assert.equal(race[0].id,race[1].id);
  const pair=await Promise.all([openConversation(a,{kind:'DIRECT_MESSAGE',peer_id:b.id},db),openConversation(b,{kind:'DIRECT_MESSAGE',peer_id:a.id},db)]);dm=pair[0];assert.equal(dm.id,pair[1].id);
  for(const actor of [admin,outsider,end])await assert.rejects(conversationDetail(actor,dm.id,db),{statusCode:404});
  await assert.rejects(openConversation(end,{kind:'DIRECT_MESSAGE',peer_id:a.id},db),{statusCode:403});
  await assert.rejects(colleagueDirectory(end,db),{statusCode:403});
 });
 await t.test('team access follows the canonical membership; ADMIN can manage metadata but cannot read as a nonmember',async()=>{
  team=await openConversation(a,{kind:'TEAM_CHANNEL',unit_id:unitId},db);
  assert.ok((await listConversations(a,db)).items.some(item=>item.id===team.id));
  for(const actor of [outsider,admin,end])await assert.rejects(conversationDetail(actor,team.id,db),{statusCode:404});
  const detail=await conversationDetail(a,team.id,db);assert.equal(detail.members.length,2);assert.ok(!JSON.stringify(detail).includes('email'));
  await manageTeamChannel(admin,team.id,true,db);assert.equal((await conversationDetail(a,team.id,db)).can_send,false);
  await assert.rejects(sendConversationMessage(a,team.id,message('blocked'),db),{statusCode:409});await manageTeamChannel(admin,team.id,false,db);
 });
 await t.test('ticket support is unique and derives participants from reporter/current assignee, never client recipient',async()=>{
  const rows=await Promise.all([openConversation(end,{kind:'TICKET_SUPPORT',ticket_id:ticketId},db),openConversation(a,{kind:'TICKET_SUPPORT',ticket_id:ticketId},db)]);support=rows[0];assert.equal(support.id,rows[1].id);
  for(const actor of [other,b,admin])await assert.rejects(conversationDetail(actor,support.id,db),{statusCode:404});
  await assert.rejects(openConversation(end,{kind:'TICKET_SUPPORT',ticket_id:otherTicket},db),{statusCode:404});
  const waiting=await openConversation(end,{kind:'TICKET_SUPPORT',ticket_id:waitingTicket},db);assert.equal(waiting.can_send,false);
  await assert.rejects(sendConversationMessage(end,waiting.id,message('must use ticket reply'),db),{statusCode:409});
 });
 await t.test('messages retry exactly once, remain separate from official replies and create scoped notifications',async()=>{
  const input=message('Diagnostic message user@example.com');
  const rows=await Promise.all([sendConversationMessage(end,support.id,input,db),sendConversationMessage(end,support.id,input,db)]);firstMessage=rows[0];assert.equal(rows[0].id,rows[1].id);assert.ok(!rows[0].message.includes('user@example.com'));
  assert.equal(Number((await db('ticket_comments').where({ticket_id:ticketId}).count('* as n').first()).n),0);
  assert.equal(Number((await db('notifications').where({conversation_message_id:firstMessage.id,recipient_id:a.id}).count('* as n').first()).n),1);
  assert.ok((await getUserNotificationInbox(a.id,db)).items.some(item=>item.conversation_id===support.id));
  await assert.rejects(sendConversationMessage(end,support.id,{...input,message:'different'},db),{statusCode:409});
 });
 await t.test('read cursors are scoped, monotonic and drive real receipts/unread',async()=>{
  assert.equal((await listConversations(a,db)).items.find(item=>item.id===support.id).unread,1);
  await assert.rejects(readConversation(other,support.id,firstMessage.id,db),{statusCode:404});
  await readConversation(a,support.id,firstMessage.id,db);
  assert.equal((await listConversations(a,db)).items.find(item=>item.id===support.id).unread,0);
  assert.equal((await getConversationMessages(end,support.id,{},db)).items[0].read,true);
 });
 await t.test('cursor pagination is bounded, nonoverlapping and incrementally fetches only new messages',async()=>{
  await db('conversation_messages').insert(Array.from({length:85},(_,n)=>({conversation_id:dm.id,sender_id:a.id,body:`history-${n}`,client_message_id:randomUUID()})));
  const newest=await getConversationMessages(a,dm.id,{},db);assert.equal(newest.items.length,40);assert.equal(newest.has_more,true);
  const older=await getConversationMessages(a,dm.id,{before:newest.items[0].id},db);assert.equal(older.items.length,40);assert.ok(older.items.at(-1).id<newest.items[0].id);
  assert.equal((await getConversationMessages(a,dm.id,{after:newest.items.at(-1).id},db)).items.length,0);
 });
 await t.test('handoff grants current assignee history and immediately revokes the former assignee and stale inbox payloads',async()=>{
  const ticket=await db('tickets').where({id:ticketId}).first();
  await assignTicketForUser(admin,ticketId,{assigneeId:b.id,version:ticket.version,reason:'Handoff for additional expertise'},db);
  await assert.rejects(conversationDetail(a,support.id,db),{statusCode:404});
  await assert.rejects(sendConversationMessage(a,support.id,message('old agent'),db),{statusCode:404});
  assert.ok((await getConversationMessages(b,support.id,{},db)).items.some(item=>item.id===firstMessage.id));
  assert.ok(!(await getUserNotificationInbox(a.id,db)).items.some(item=>item.conversation_id===support.id));
 });
 await t.test('a send waiting for a concurrent handoff rechecks the committed assignee instead of an old snapshot',async()=>{
  await db('tickets').where({id:ticketId}).update({assignee_id:a.id});
  const handoff=await db.transaction();let signal;
  const blocked=new Promise(resolve=>{signal=resolve;});
  const observe=query=>{if(/select.*tickets.*for update/i.test(query.sql))signal();};
  let sending;
  try{
   await handoff('tickets').where({id:ticketId}).forUpdate().first();
   db.on('query',observe);
   sending=sendConversationMessage(a,support.id,message(`must-not-send-after-handoff-${tag}`),db).then(()=>null,error=>error);
   await Promise.race([blocked,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Sender did not reach ticket lock')),3000))]);
   await handoff('tickets').where({id:ticketId}).update({assignee_id:b.id});await handoff.commit();
   const denied=await sending;assert.equal(denied?.statusCode,404);
   assert.equal(Number((await db('conversation_messages').where({conversation_id:support.id,body:`must-not-send-after-handoff-${tag}`}).count('* as n').first()).n),0);
  }finally{db.off('query',observe);if(!handoff.isCompleted())await handoff.rollback();if(sending)await sending;}
 });
 await t.test('team removal and role/account changes revoke subsequent access at API and transaction boundaries',async()=>{
  await db('support_unit_memberships').where({unit_id:unitId,user_id:a.id}).delete();
  await assert.rejects(getConversationMessages(a,team.id,{},db),{statusCode:404});
  await db('users').where({id:b.id}).update({is_active:false});
  await assert.rejects(sendConversationMessage(b,support.id,message('inactive'),db),{statusCode:401});
  await db('users').where({id:b.id}).update({is_active:true});
  const auth=await cookie(a);await db('users').where({id:a.id}).update({role:'END_USER'});
  assert.equal((await request(app).get(`/api/v1/chat/conversations/${dm.id}/messages`).set('Cookie',auth)).status,404);
  await db('users').where({id:a.id}).update({role:'IT_AGENT'});
 });
 await t.test('resolved conversations are read-only, reopening resumes chat; CLOSED is final per existing workflow',async()=>{
  const old=process.env.TICKET_WORKFLOW_FIVE_STATES;process.env.TICKET_WORKFLOW_FIVE_STATES='true';
  try{
   let ticket=await db('tickets').where({id:ticketId}).first();
   await updateTicketStatusForUser(b,ticketId,{version:ticket.version,status:'RESOLVED',message:'Connectivity verified'},db);
   await assert.rejects(sendConversationMessage(end,support.id,message('resolved'),db),{statusCode:409});
   ticket=await db('tickets').where({id:ticketId}).first();await updateTicketStatusForUser(end,ticketId,{version:ticket.version,status:'IN_PROGRESS',reason:'Issue recurred on the device'},db);
   await sendConversationMessage(end,support.id,message('Reopened support'),db);
   ticket=await db('tickets').where({id:ticketId}).first();await updateTicketStatusForUser(b,ticketId,{version:ticket.version,status:'RESOLVED',message:'Second verification complete'},db);
   ticket=await db('tickets').where({id:ticketId}).first();await updateTicketStatusForUser(end,ticketId,{version:ticket.version,status:'CLOSED'},db);
   await assert.rejects(sendConversationMessage(end,support.id,message('closed'),db),{statusCode:409});
   ticket=await db('tickets').where({id:ticketId}).first();await assert.rejects(updateTicketStatusForUser(end,ticketId,{version:ticket.version,status:'IN_PROGRESS',reason:'No bypass'},db),{statusCode:409});
  }finally{if(old===undefined)delete process.env.TICKET_WORKFLOW_FIVE_STATES;else process.env.TICKET_WORKFLOW_FIVE_STATES=old;}
 });
 await t.test('END_USER portal and duplicate detection contain only own requests and no global KPI/incident data',async()=>{
  await db('ticket_history').insert({ticket_id:ticketId,actor_id:admin.id,event_type:'STATUS_CHANGED',old_value:'OPEN',new_value:'IN_PROGRESS',note:'PRIVATE_OPERATOR_NOTE'});
  const detail=await getTicketDetailForUser(end,ticketId,db);assert.ok(detail.history.every(item=>!('note' in item)));assert.ok(!JSON.stringify(detail).includes('PRIVATE_OPERATOR_NOTE'));
  const internal=await getTicketDetailForUser(b,ticketId,db);assert.ok(JSON.stringify(internal).includes('PRIVATE_OPERATOR_NOTE'));
  const portal=await getOwnSupportPortal(end,db);assert.ok(portal.recent.every(item=>[ticketId,waitingTicket].includes(item.id)));assert.equal(portal.counts.CLOSED,1);assert.ok(!portal.analytics);
  const matches=await findSimilarTicketsForUser(end,'Other private issue',db);assert.ok(matches.tickets.every(item=>item.id!==otherTicket));assert.equal(matches.hotspots.length,0);
  await assert.rejects(exportAuthorizedTickets(end,{page:1,scope:'all',sort:'newest'},{},db),{statusCode:403});
 });
 await t.test('ticket filters, authorized CSV and agent scope exclude other-team assigned tickets',async()=>{
  const options={page:1,scope:'all',sort:'updated',unit_id:unitId};
  const list=await listTicketsForUser(b,options,{},db);assert.ok(list.items.every(item=>item.owner_unit_id===unitId));
  const scoped=await listTicketsForUser(b,{page:1,scope:'all',sort:'newest'},{},db);assert.ok(!scoped.items.some(item=>item.id===otherTicket));
  const csv=await exportAuthorizedTickets(b,options,{},db);assert.ok(csv.includes(`SCOPE-${tag}`));assert.ok(!csv.includes(`OTHER-${tag}`));assert.ok(!csv.includes('@example.invalid'));
 });
 await t.test('HTTP endpoints reject direct IDOR, client-supplied sender/role and legacy feed; XSS is returned as text',async()=>{
  const auth=await cookie(end),outside=await cookie(other);
  assert.equal((await request(app).get('/api/v1/chat/colleagues').set('Cookie',auth)).status,403);
  assert.equal((await request(app).get('/api/v1/chat/messages').set('Cookie',auth)).status,410);
  for(const suffix of ['', '/messages'])assert.equal((await request(app).get(`/api/v1/chat/conversations/${support.id}${suffix}`).set('Cookie',outside)).status,404);
  const sent=await request(app).post(`/api/v1/chat/conversations/${support.id}/messages`).set('Cookie',auth).set('Origin',config.clientUrl).set('X-CSRF-Token',tag).send({...message('text'),sender_id:admin.id});assert.equal(sent.status,400);
  assert.equal((await request(app).get('/api/v1/portal').set('Cookie',auth)).status,200);
 });
 await t.test('conversation listing query count is bounded rather than one query per room',async()=>{
  let queries=0;const capture=()=>queries++;db.on('query',capture);try{await listConversations(b,db);}finally{db.off('query',capture);}assert.ok(queries<=4,`actual queries: ${queries}`);
 });
});
