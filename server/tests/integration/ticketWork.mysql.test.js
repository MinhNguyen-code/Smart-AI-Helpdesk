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
import {getTicketWork,saveTicketWork,addWorkEntry} from '../../src/services/ticketWorkService.js';
import {updateTicketStatusForUser,assignTicketForUser} from '../../src/services/ticketService.js';
import {workTemplates} from '../../src/policies/ticketWorkPolicy.js';
import {validateWorkInput} from '../../src/validators/ticketWorkValidator.js';
test('IT incident work records on an isolated MySQL instance',{skip:process.env.RUN_IMPROVEMENT_INTEGRATION!=='1'},async t=>{
 t.after(()=>db.destroy());assert.equal(config.nodeEnv,'test');assert.equal(config.db.name,'smart_it_helpdesk_new_test');assert.equal(config.db.user,'sih_new_test');assert.equal(config.db.port,13307);
 const [[identity]]=await db.raw('SELECT @@datadir AS dir,@@port AS port,DATABASE() AS name');
 assert.equal(identity.port,13307);assert.equal(identity.name,config.db.name);assert.equal(path.resolve(identity.dir).toLowerCase(),path.resolve(process.env.ISOLATED_IMPROVEMENT_DATADIR).toLowerCase());assert.ok(path.resolve(identity.dir).toLowerCase().startsWith(path.resolve('work/production-improvements/mysql-').toLowerCase()));
 const migrator=knex(createDatabaseConfig('test','migration'));try{await migrator.migrate.latest();}finally{await migrator.destroy();}
 const token=randomUUID();async function actor(role){const[id]=await db('users').insert({role,email:`work-${randomUUID()}@example.invalid`,full_name:'Synthetic '+role,is_active:true});return db('users').where({id}).first();}
 const admin=await actor('ADMIN'),a=await actor('IT_AGENT'),b=await actor('IT_AGENT'),end=await actor('END_USER'),other=await actor('END_USER');
 const [id]=await db('tickets').insert({ticket_code:randomUUID().replaceAll('-',''),title:'Wi-Fi classroom acceptance',description:'Synthetic isolated incident',reporter_id:end.id,assignee_id:a.id,status:'IN_PROGRESS',work_plan_required:true});
 const input=(version,ticket_version,ready=false)=>validateWorkInput({version,ticket_version,template_key:'NETWORK',diagnosis:ready?'INTERNAL_DIAGNOSIS: kiểm tra kết nối hai thiết bị.':'',root_cause:ready?'DNS của thiết bị cấu hình không đúng.':'',actions_taken:ready?'Khôi phục DNS theo cấu hình được phê duyệt.':'',verification:ready?'Đã kiểm tra LMS và truy cập Internet sau xử lý.':'',public_summary:ready?'Đã khôi phục kết nối. Mời bạn thử lại thao tác ban đầu.':'',checks:workTemplates.NETWORK.checks.map(row=>({key:row.key,result:ready?'DONE':'TODO',note:''}))});
 const current=()=>db('tickets').where({id}).first();
 await t.test('unfinished work blocks resolution without changing ticket or adding public comments',async()=>{
  await assert.rejects(updateTicketStatusForUser(a,id,{version:1,status:'RESOLVED',message:'Kết nối đã hoạt động.'},db),error=>error.code==='WORK_RECORD_INCOMPLETE');
  assert.equal((await current()).status,'IN_PROGRESS');assert.equal((await current()).version,1);
 });
 await t.test('partial records persist, version conflicts preserve stored evidence and logs are append-only',async()=>{
  const saved=await saveTicketWork(a,id,input(0,1),db);assert.equal(saved.version,1);assert.equal(saved.ticket_version,2);
  await assert.rejects(saveTicketWork(a,id,input(0,2,true),db),error=>error.code==='STALE_WORK_VERSION');
  assert.equal((await getTicketWork(a,id,{},db)).record.diagnosis,'');
 });
 await t.test('reporter sees only progress; outsiders and forged access cannot see internal work',async()=>{
  const result=await getTicketWork(end,id,{},db);assert.ok(!('record'in result));assert.ok(!('entries'in result));assert.equal(result.progress.total,5);
  await assert.rejects(getTicketWork(other,id,{},db),error=>error.statusCode===404);
  await assert.rejects(saveTicketWork(b,id,input(1,2,true),db),error=>error.code==='WORK_ACCESS_DENIED');
 });
 await t.test('admin intervention needs an explicit reason and is audited; completing work does not publish it',async()=>{
  await assert.rejects(saveTicketWork(admin,id,input(1,2,true),db),error=>error.code==='WORK_OVERRIDE_REASON_REQUIRED');
  await saveTicketWork(admin,id,{...input(1,2,true),override_reason:'Đối chiếu nghiệm thu trong môi trường riêng.'},db);
  const endView=await getTicketWork(end,id,{},db);assert.equal(endView.published_summary,null);assert.ok(!JSON.stringify(endView).includes('INTERNAL_DIAGNOSIS'));
  assert.ok(await db('audit_logs').where({actor_id:admin.id,action:'WORK_RECORD_UPDATED',entity_id:String(id)}).first());
 });
 await t.test('log retries are idempotent, do not create public replies or expose content to reporter',async()=>{
  const message={ticket_version:3,entry_type:'DIAGNOSIS',body:'INTERNAL_TRACE: đối chiếu thiết bị kiểm thử.',client_message_id:randomUUID()};
  const first=await addWorkEntry(a,id,message,db),again=await addWorkEntry(a,id,message,db);assert.equal(first.id,again.id);assert.equal((await current()).version,4);
  assert.equal(Number((await db('ticket_comments').where('ticket_id',id).count('* as n').first()).n),0);
 });
 await t.test('handoff revokes former assignee writes while preserving work for the new assignee',async()=>{
  await assignTicketForUser(admin,id,{assigneeId:b.id,version:4,reason:'Bàn giao người phụ trách thật trong fixture.'},db);
  await assert.rejects(saveTicketWork(a,id,input(2,5,true),db),error=>error.code==='WORK_ACCESS_DENIED');
  assert.ok((await getTicketWork(b,id,{},db)).record.diagnosis.includes('INTERNAL_DIAGNOSIS'));
 });
 await t.test('resolution publishes only the explicit handover and makes work read-only',async()=>{
  await updateTicketStatusForUser(b,id,{version:5,status:'RESOLVED',message:'PUBLIC_HANDOVER: Kết nối đã ổn định; mời bạn kiểm tra lại.'},db);
  const value=await getTicketWork(end,id,{},db);assert.ok(value.published_summary.startsWith('PUBLIC_HANDOVER'));assert.ok(!JSON.stringify(value).includes('INTERNAL_DIAGNOSIS'));
  await assert.rejects(saveTicketWork(b,id,input(2,6,true),db),error=>error.code==='WORK_TICKET_NOT_ACTIVE');
 });
 await t.test('reopen retains diagnosis but requires fresh verification; old tickets remain compatible',async()=>{
  const previousFlag=process.env.TICKET_WORKFLOW_FIVE_STATES;process.env.TICKET_WORKFLOW_FIVE_STATES='true';
  try{await updateTicketStatusForUser(end,id,{version:6,status:'IN_PROGRESS',reason:'Lỗi xuất hiện lại sau khi khởi động.'},db);const record=(await getTicketWork(b,id,{},db)).record;assert.ok(record.diagnosis.includes('INTERNAL_DIAGNOSIS'));assert.equal(record.verification,'');assert.equal(record.checks.find(row=>row.key==='verify').result,'TODO');await assert.rejects(updateTicketStatusForUser(b,id,{version:7,status:'RESOLVED',message:'Thử đóng lại không kiểm chứng.'},db),error=>error.code==='WORK_RECORD_INCOMPLETE');}finally{if(previousFlag===undefined)delete process.env.TICKET_WORKFLOW_FIVE_STATES;else process.env.TICKET_WORKFLOW_FIVE_STATES=previousFlag;}
  const[legacy]=await db('tickets').insert({ticket_code:randomUUID().replaceAll('-',''),title:'Legacy ticket',description:'No reset of old workflow',reporter_id:end.id,assignee_id:a.id,status:'IN_PROGRESS'});
  await updateTicketStatusForUser(a,legacy,{version:1,status:'RESOLVED'},db);assert.equal((await db('tickets').where('id',legacy).first()).status,'RESOLVED');
 });
 await t.test('HTTP enforces CSRF, private projection and rejects sender/role injection',async()=>{
  async function cookie(user){const sid=randomUUID();await db('sessions').insert({session_id:sid,expires:Date.now()+3600000,data:JSON.stringify({cookie:{path:'/',httpOnly:true},user:{id:user.id,role:user.role},csrfToken:token})});const sig=createHmac('sha256',config.session.secret).update(sid).digest('base64').replace(/=+$/,'');return`${config.session.name}=${encodeURIComponent(`s:${sid}.${sig}`)}`;}
  const endCookie=await cookie(end),staffCookie=await cookie(b);
  const visible=await request(app).get(`/api/v1/tickets/${id}/work`).set('Cookie',endCookie);assert.equal(visible.status,200);assert.ok(!JSON.stringify(visible.body).includes('INTERNAL_DIAGNOSIS'));
  assert.equal((await request(app).put(`/api/v1/tickets/${id}/work`).set('Cookie',staffCookie).send(input(3,7,true))).status,403);
  assert.equal((await request(app).put(`/api/v1/tickets/${id}/work`).set('Cookie',staffCookie).set('Origin',config.clientUrl).set('X-CSRF-Token',token).send({...input(3,7,true),role:'ADMIN'})).status,400);
 });
 await t.test('a stale staff session cannot write after demotion or deactivation',async()=>{
  try{
   await db('users').where({id:b.id}).update({role:'END_USER'});
   await assert.rejects(saveTicketWork(b,id,input(3,7,true),db),error=>error.code==='WORK_ACCESS_DENIED');
   await db('users').where({id:b.id}).update({role:'IT_AGENT',is_active:false});
   await assert.rejects(saveTicketWork(b,id,input(3,7,true),db),error=>error.statusCode===401);
   assert.equal((await current()).version,7);
  }finally{await db('users').where({id:b.id}).update({role:'IT_AGENT',is_active:true});}
 });
 await t.test('concurrent saves and save-versus-resolve serialize under the parent ticket lock',async()=>{
  const[raceId]=await db('tickets').insert({ticket_code:randomUUID().replaceAll('-',''),title:'Concurrent work acceptance',description:'Isolated concurrency fixture',reporter_id:end.id,assignee_id:a.id,status:'IN_PROGRESS',work_plan_required:true});
  const saves=await Promise.allSettled([saveTicketWork(a,raceId,input(0,1,true),db),saveTicketWork(a,raceId,input(0,1,true),db)]);
  assert.equal(saves.filter(row=>row.status==='fulfilled').length,1);assert.equal(saves.find(row=>row.status==='rejected').reason.code,'STALE_VERSION');
  const changes=await Promise.allSettled([saveTicketWork(a,raceId,input(1,2,true),db),updateTicketStatusForUser(a,raceId,{version:2,status:'RESOLVED',message:'PUBLIC_RACE: đã kiểm chứng kết nối thực tế.'},db)]);
  assert.equal(changes.filter(row=>row.status==='fulfilled').length,1);
  assert.equal((await db('tickets').where({id:raceId}).first()).version,3);
  const record=await db('ticket_work_records').where('ticket_id',raceId).first();
  assert.ok(record.version===1||record.version===2);
  assert.ok(Number((await db('ticket_comments').where('ticket_id',raceId).count('* as n').first()).n)<=1);
 });
});
