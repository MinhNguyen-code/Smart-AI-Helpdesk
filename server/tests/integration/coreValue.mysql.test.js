import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import knex from 'knex';
import config from '../../src/config/index.js';
import {db} from '../../src/db/index.js';
import {createDatabaseConfig} from '../../../knexfile.js';
import {runSlaCheck} from '../../src/services/slaService.js';
import {processEmailOutbox} from '../../src/services/emailOutboxService.js';
import {getAnalyticsSummary,getAnalyticsCategories} from '../../src/services/analyticsService.js';
import {getRecentTicketsForHotspotDetection} from '../../src/repositories/analyticsRepository.js';

test('core value: current-scope SLA delivery, automatic worker and incident-only statistics',{skip:process.env.RUN_IMPROVEMENT_INTEGRATION!=='1'},async t=>{
 assert.equal(config.nodeEnv,'test');assert.equal(config.db.port,13307);assert.equal(config.db.name,'smart_it_helpdesk_new_test');
 const[[identity]]=await db.raw('SELECT @@datadir AS dir,@@port AS port,CURRENT_USER() AS account');assert.equal(identity.port,13307);assert.equal(identity.account,'sih_new_test@127.0.0.1');assert.equal(path.resolve(identity.dir).toLowerCase(),path.resolve(process.env.ISOLATED_IMPROVEMENT_DATADIR).toLowerCase());assert.ok(path.resolve(identity.dir).toLowerCase().startsWith(path.resolve('work/production-improvements/mysql-').toLowerCase()));
 const migration=knex(createDatabaseConfig('test','migration'));try{await migration.migrate.latest();}finally{await migration.destroy();}
 const users=[],tickets=[],categories=[],units=[];let child;
 async function actor(role){const[id]=await db('users').insert({email:`core-${randomUUID()}@example.invalid`,full_name:'Core acceptance '+role,role,is_active:true});users.push(id);return{id,role};}
 async function ticket(fields={}){const[id]=await db('tickets').insert({ticket_code:randomUUID().replaceAll('-',''),reporter_id:reporter.id,title:'Synthetic core acceptance',description:'Isolated fixture',ticket_kind:'INCIDENT',...fields});tickets.push(id);return id;}
 const reporter=await actor('END_USER'),assigned=await actor('IT_AGENT'),outside=await actor('IT_AGENT'),admin=await actor('ADMIN');
 try{
  await t.test('SLA queues only scoped staff and skips revoked or downgraded recipients at dispatch',async()=>{
   const[unit]=await db('support_units').insert({code:'CORE_'+randomUUID().slice(0,8),name:'Isolated core unit',is_active:true});units.push(unit);await db('support_unit_memberships').insert({unit_id:unit,user_id:assigned.id});
   const id=await ticket({owner_unit_id:unit,response_deadline_at:new Date(Date.now()-120000),resolution_deadline_at:new Date(Date.now()+3600000)});
   await runSlaCheck(db,id-1);const notices=await db('notifications').where({ticket_id:id,notification_type:'SLA_BREACH'});assert.ok(notices.some(row=>row.recipient_id===assigned.id));assert.ok(notices.some(row=>row.recipient_id===admin.id));assert.ok(!notices.some(row=>row.recipient_id===outside.id));
   await db('support_unit_memberships').where({unit_id:unit,user_id:assigned.id}).delete();let sent=0;const sender=async message=>{sent++;return{accepted:[message.to]};};
   // next_attempt_at has second precision; advance the test clock past rounding.
   const notice=notices.find(row=>row.recipient_id===assigned.id);assert.equal((await processEmailOutbox(db,sender,new Date(Date.now()+2000),notice.id)).skipped,1);assert.equal(sent,0);
   const adminNotice=notices.find(row=>row.recipient_id===admin.id);await db('users').where({id:admin.id}).update({role:'END_USER'});assert.equal((await processEmailOutbox(db,sender,new Date(Date.now()+2000),adminNotice.id)).skipped,1);assert.equal(sent,0);await db('users').where({id:admin.id}).update({role:'ADMIN'});
   const assignedId=await ticket({assignee_id:assigned.id,response_deadline_at:new Date(Date.now()-60000)});await runSlaCheck(db,assignedId-1);const queued=await db('notifications').where({ticket_id:assignedId,recipient_id:assigned.id}).first();assert.ok(queued);await db('tickets').where({id:assignedId}).update({assignee_id:outside.id});assert.deepEqual(await processEmailOutbox(db,sender,new Date(Date.now()+2000),queued.id),{processed:1,skipped:1});assert.equal(sent,0);
  });
  await t.test('mean and category denominator exclude service requests; both response and resolution obligations count',async()=>{
   for(const name of ['Alpha','Beta']){const[id]=await db('categories').insert({name:'Core '+name+' '+randomUUID()});categories.push(id);}
   const created=new Date('2031-01-01T00:00:00Z'),range={start:'2031-01-01',endExclusive:'2031-01-02'};
   await ticket({created_at:created,category_id:categories[0],status:'RESOLVED',resolved_at:new Date('2031-01-01T00:10:00Z')});
   await ticket({created_at:created,category_id:categories[1],status:'RESOLVED',resolved_at:new Date('2031-01-01T00:30:00Z')});
   await ticket({created_at:created,category_id:categories[1],ticket_kind:'SERVICE_REQUEST',status:'RESOLVED',resolved_at:new Date('2031-01-01T06:00:00Z')});
   const summary=await getAnalyticsSummary(range,db),rows=await getAnalyticsCategories(range,db);assert.equal(summary.total,3);assert.equal(summary.incidentTotal,2);assert.equal(summary.incidentMttrCount,2);assert.equal(summary.incidentMttrSeconds,1200);assert.deepEqual(rows.map(row=>row.percent),[50,50]);assert.equal(rows.reduce((sum,row)=>sum+row.count,0),2);
   const candidates=await getRecentTicketsForHotspotDetection(created,db);assert.ok(candidates.every(row=>!tickets.includes(row.id)||row.id!==tickets.at(-1)));
   const before=await getAnalyticsSummary({start:'2032-01-01',endExclusive:'2032-01-02'},db);assert.equal(before.slaEvaluated,0);
   await ticket({created_at:new Date('2032-01-01'),response_deadline_at:new Date(Date.now()-60000),resolution_deadline_at:new Date(Date.now()+3600000)});
   await ticket({created_at:new Date('2032-01-01'),first_response_at:new Date(),response_deadline_at:new Date(Date.now()-60000),resolution_deadline_at:new Date(Date.now()+3600000)});
   await ticket({created_at:new Date('2032-01-01'),ticket_kind:'SERVICE_REQUEST',approval_status:'PENDING',response_deadline_at:null,resolution_deadline_at:null});
   const after=await getAnalyticsSummary({start:'2032-01-01',endExclusive:'2032-01-02'},db);assert.equal(after.slaBreachedCount,2);assert.equal(after.slaEvaluated,0);
  });
  await t.test('normal server launch with supervised worker emits an alert without manual SLA invocation',async()=>{
   const done=await ticket({status:'RESOLVED',resolved_at:new Date(),response_deadline_at:new Date(Date.now()-120000),resolution_deadline_at:new Date(Date.now()-60000)});
   const id=await ticket({assignee_id:outside.id,response_deadline_at:new Date(Date.now()-60000),resolution_deadline_at:new Date(Date.now()+3600000)});
   child=spawn(process.execPath,['server/src/index.js','--with-sla-worker'],{env:{...process.env,NODE_ENV:'test',HOST:'127.0.0.1',PORT:'5010',CLIENT_URL:'http://127.0.0.1:5010',GEMINI_API_KEY:'',GOOGLE_CLIENT_ID:'',GOOGLE_CLIENT_SECRET:'',SMTP_HOST:'',SMTP_USER:'',SMTP_PASSWORD:''},stdio:['ignore','pipe','pipe'],windowsHide:true});let output='';for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>{output+=chunk;});
   let notice;for(let attempt=0;attempt<100;attempt++){notice=await db('notifications').where({ticket_id:id,recipient_id:outside.id,notification_type:'SLA_BREACH'}).first();if(notice)break;if(child.exitCode!==null)throw new Error('Test worker exited before alert');await new Promise(resolve=>setTimeout(resolve,100));}
   assert.ok(notice,'supervised worker should create overdue alert automatically');assert.match(output,/SLA worker started/);assert.match(output,/"event":"sla_check"/);assert.equal((await db('notifications').where({ticket_id:id,recipient_id:outside.id})).length,1);
   assert.equal((await db('notifications').where({ticket_id:done,notification_type:'SLA_BREACH'})).length,0,'historical resolved breaches belong in reports, not new operational alerts');
  });
 }finally{
  if(child&&child.exitCode===null){const exited=new Promise(resolve=>child.once('exit',resolve));child.kill();await exited;}
  if(tickets.length){const notificationIds=await db('notifications').whereIn('ticket_id',tickets).pluck('id');if(notificationIds.length)await db('email_outbox').whereIn('notification_id',notificationIds).delete();await db('notifications').whereIn('ticket_id',tickets).delete();await db('tickets').whereIn('id',tickets).delete();}
  if(units.length){await db('support_unit_memberships').whereIn('unit_id',units).delete();await db('support_units').whereIn('id',units).delete();}if(categories.length)await db('categories').whereIn('id',categories).delete();if(users.length)await db('users').whereIn('id',users).delete();await db.destroy();
 }
});
