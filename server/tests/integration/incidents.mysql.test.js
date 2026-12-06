import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {promisify} from 'node:util';
import signature from 'cookie-signature';
import request from 'supertest';
import knex from 'knex';
import app from '../../src/app.js';
import config from '../../src/config/index.js';
import {db} from '../../src/db/index.js';
import {createDatabaseConfig} from '../../../knexfile.js';
import {DatabaseSessionStore} from '../../src/db/sessionStore.js';
import * as service from '../../src/services/incidentService.js';
import {incidentContent,incidentLink,publicIncidentUpdate} from '../../src/validators/incidentValidator.js';
import {getUserNotificationInbox} from '../../src/services/notificationService.js';
import {processEmailOutbox} from '../../src/services/emailOutboxService.js';

test('B08 scoped Incident/Problem investigation, candidates, history and affected-user updates',{skip:process.env.RUN_IMPROVEMENT_INTEGRATION!=='1'},async t=>{
  assert.equal(config.nodeEnv,'test');assert.equal(config.db.name,'smart_it_helpdesk_new_test');assert.equal(config.db.port,13307);
  const [[identity]]=await db.raw('SELECT @@datadir AS dir,@@port AS port,CURRENT_USER() AS account');
  assert.equal(identity.port,13307);assert.equal(identity.account,'sih_new_test@127.0.0.1');assert.equal(path.resolve(identity.dir).toLowerCase(),path.resolve(process.env.ISOLATED_IMPROVEMENT_DATADIR).toLowerCase());assert.ok(path.resolve(identity.dir).toLowerCase().startsWith(path.resolve('work/production-improvements/mysql-').toLowerCase()));
  const migration=knex(createDatabaseConfig('test','migration'));try{await migration.migrate.latest();}finally{await migration.destroy();}
  const users=[],records=[],tickets=[],units=[],managedServices=[],sids=[],store=new DatabaseSessionStore();let category;
  async function actor(role){const[id]=await db('users').insert({role,email:`incident-${randomUUID()}@example.invalid`,full_name:'B08 synthetic '+role,is_active:true});users.push(id);return{id,role};}
  const content=(patch={})=>incidentContent({kind:'MAJOR_INCIDENT',title:'B08 lab outage',summary:'Synthetic investigation, no shared cause assumed.',location:'Lab A',category_id:category||null,it_service_id:null,owner_unit_id:null,incident_id:null,status:'OPEN',root_cause_state:'UNKNOWN',root_cause:'Internal diagnostic hypothesis only.',workaround:'',permanent_solution:'',prevention:[],version:0,request_id:randomUUID(),...patch});
  const ownTicket=async(reporter,assignee,patch={})=>{const[id]=await db('tickets').insert({ticket_code:randomUUID().replaceAll('-',''),title:'B08 lab outage Wi-Fi',description:'Synthetic issue',reporter_id:reporter.id,assignee_id:assignee?.id||null,status:'IN_PROGRESS',category_id:category,...patch});tickets.push(id);return id;};
  const current=id=>db('incident_records').where({id}).first();
  const link=(ticket,version,patch={})=>incidentLink({ticket_id:ticket,linked:true,version,request_id:randomUUID(),...patch});
  let admin,agent,peer,end,other,unit,record,own,privateTicket,oldTicket,sameUnitTicket;
  try{
    admin=await actor('ADMIN');agent=await actor('IT_AGENT');peer=await actor('IT_AGENT');end=await actor('END_USER');other=await actor('END_USER');
    [category]=await db('categories').insert({name:'B08_'+randomUUID().slice(0,8),is_active:true});
    [unit]=await db('support_units').insert({code:'B08_'+randomUUID().slice(0,8),name:'B08 network team',is_active:true});units.push(unit);
    await db('support_unit_memberships').insert({unit_id:unit,user_id:agent.id,is_available:true});
    own=await ownTicket(end,agent,{owner_unit_id:unit,routing_status:'ASSIGNED'});privateTicket=await ownTicket(other,peer);oldTicket=await ownTicket(end,agent,{created_at:new Date(Date.now()-40*86400000)});
    await db('ticket_work_records').insert({ticket_id:own,template_key:'GENERAL',checks:'[]',diagnosis:'',root_cause:'',actions_taken:'',verification:'',public_summary:'',follow_up:'',location:'Lab A',updated_by:agent.id});
    await db('ticket_work_records').insert({ticket_id:privateTicket,template_key:'GENERAL',checks:'[]',diagnosis:'',root_cause:'',actions_taken:'',verification:'',public_summary:'',follow_up:'',location:'Restricted lab secret',updated_by:peer.id});
    await t.test('current actor role, private record scope and concurrent UUID creation',async()=>{
      await assert.rejects(service.saveIncident({...end,role:'ADMIN'},null,content()),e=>e.statusCode===403);
      const input=content({owner_unit_id:unit});const results=await Promise.all([service.saveIncident(agent,null,input),service.saveIncident(agent,null,input)]);
      record=results[0].id;records.push(record);assert.equal(results[1].id,record);assert.equal(results.filter(row=>row.replayed).length,1);assert.equal((await db('incident_events').where({record_id:record})).length,1);
      await assert.rejects(service.readIncident(end,record),e=>e.statusCode===403);await assert.rejects(service.readIncident(peer,record),e=>e.statusCode===404);
      assert.equal((await service.readIncident(agent,record)).root_cause_state,'UNKNOWN');
      await assert.rejects(service.saveIncident(agent,record,content({owner_unit_id:unit,version:0})),e=>e.code==='INCIDENT_VERSION_CONFLICT');
    });
    await t.test('candidate rules expose only authorized internal ticket context and a bounded time window',async()=>{
      const result=await service.incidentCandidates(agent,record,{q:'Wi-Fi',days:'7'});
      assert.ok(result.items.some(row=>row.id===own));assert.ok(!result.items.some(row=>[privateTicket,oldTicket].includes(row.id)));assert.ok(!JSON.stringify(result).includes('Restricted lab secret'));
      const match=result.items.find(row=>row.id===own);assert.ok(match.reasons.includes('Cùng danh mục'));assert.ok(match.reasons.includes('Cùng khu vực đã ghi trong hồ sơ xử lý'));assert.ok(!match.reasons.includes('Dịch vụ đã được liên kết thủ công'));
      assert.match(result.notice,/không suy chung nguyên nhân/);
      await db('support_unit_memberships').where({unit_id:unit,user_id:agent.id}).delete();
      await assert.rejects(service.readIncident(agent,record),e=>e.statusCode===404);await assert.rejects(service.linkIncidentTicket(agent,record,link(own,1)),e=>e.statusCode===404);
      await db('support_unit_memberships').insert({unit_id:unit,user_id:agent.id,is_available:true});
    });
    await t.test('same-unit peer metadata never exposes another assignee private work location',async()=>{
      await db('support_unit_memberships').insert({unit_id:unit,user_id:peer.id,is_available:true});
      const peerTicket=await ownTicket(other,peer,{owner_unit_id:unit,routing_status:'ASSIGNED',title:'Unrelated screen fault'});sameUnitTicket=peerTicket;
      await db('ticket_work_records').insert({ticket_id:peerTicket,template_key:'GENERAL',checks:'[]',diagnosis:'',root_cause:'',actions_taken:'',verification:'',public_summary:'',follow_up:'',location:'Confidential same-unit lab',updated_by:peer.id});
      const probe=await service.saveIncident(agent,null,content({title:'Probe unknown source',category_id:null,location:'Confidential same-unit lab',owner_unit_id:unit}));records.push(probe.id);
      const result=await service.incidentCandidates(agent,probe.id,{q:'nonmatchinguniquephrase',days:'7'});assert.ok(!result.items.some(row=>row.id===peerTicket));
      const metadata=await service.incidentCandidates(agent,record,{q:'screen',days:'7'});const visible=metadata.items.find(row=>row.id===peerTicket);assert.ok(visible);assert.ok(!visible.reasons.some(reason=>reason.includes('khu vực')));assert.equal(visible.can_link,false);assert.ok(!JSON.stringify(visible).includes('Confidential'));
    });
    await t.test('manual links enforce handle permission, ticket kind, version and safe retries without changing SLA/lifecycle',async()=>{
      const before=await db('tickets').where({id:own}).first();
      const input=link(own,1);assert.equal((await service.linkIncidentTicket(agent,record,input)).version,2);assert.equal((await service.linkIncidentTicket(agent,record,input)).replayed,true);
      const after=await db('tickets').where({id:own}).first();for(const key of ['status','assignee_id','version','first_response_at','response_deadline_at','resolution_deadline_at'])assert.deepEqual(after[key],before[key]);
      await assert.rejects(service.linkIncidentTicket(agent,record,link(privateTicket,2)),e=>e.statusCode===403);
      const serviceRequest=await ownTicket(end,agent,{ticket_kind:'SERVICE_REQUEST'});await assert.rejects(service.linkIncidentTicket(agent,record,link(serviceRequest,2)),e=>e.statusCode===404);
      const results=await Promise.allSettled([service.linkIncidentTicket(agent,record,link(own,2,{linked:false})),service.linkIncidentTicket(agent,record,link(own,2,{linked:false}))]);assert.equal(results.filter(row=>row.status==='fulfilled').length,1);assert.equal(results.filter(row=>row.status==='rejected')[0].reason.code,'INCIDENT_VERSION_CONFLICT');
      await service.linkIncidentTicket(agent,record,link(own,3));assert.equal((await service.readIncident(agent,record)).links.length,1);
    });
    await t.test('explicit public update reaches affected reporters only, is idempotent and never changes SLA',async()=>{
      const before=await db('tickets').where({id:own}).first();const input=publicIncidentUpdate({message:'Public recovery update: please retry the original task.',confirmed:true,version:4,request_id:randomUUID()});
      assert.equal((await service.publishIncidentUpdate(agent,record,input)).recipients,1);assert.equal((await service.publishIncidentUpdate(agent,record,input)).replayed,true);
      const notices=await db('notifications').where({ticket_id:own,notification_type:'INCIDENT_UPDATE'});assert.equal(notices.length,1);assert.equal(notices[0].recipient_id,end.id);assert.equal(notices[0].message,input.message);assert.ok(!notices[0].message.includes('Internal diagnostic'));
      assert.ok((await getUserNotificationInbox(end.id)).items.some(row=>row.id===notices[0].id));assert.ok(!(await getUserNotificationInbox(other.id)).items.some(row=>row.id===notices[0].id));
      assert.equal((await db('email_outbox').where({notification_id:notices[0].id})).length,1);
      const after=await db('tickets').where({id:own}).first();for(const key of ['status','version','first_response_at','response_deadline_at','resolution_deadline_at'])assert.deepEqual(after[key],before[key]);
      await db('tickets').where({id:own}).update({assignee_id:peer.id});await assert.rejects(service.publishIncidentUpdate(agent,record,{...input,version:5,request_id:randomUUID()}),e=>e.statusCode===403);await db('tickets').where({id:own}).update({assignee_id:agent.id});
      await db('tickets').where({id:own}).update({reporter_id:other.id});let sent=0;assert.equal((await processEmailOutbox(db,async()=>{sent++;},new Date(Date.now()+2000),notices[0].id)).skipped,1);assert.equal(sent,0);await db('tickets').where({id:own}).update({reporter_id:end.id});
    });
    await t.test('Problem is distinct, gates completion on verified cause and prevention, retains immutable history',async()=>{
      const start=content({kind:'PROBLEM',incident_id:record,owner_unit_id:unit,title:'B08 recurrent network problem'});const problem=await service.saveIncident(agent,null,start);records.unshift(problem.id);
      const prevention={id:randomUUID(),action:'Review network configuration before changes',owner:'Network team',due_date:'2026-12-06',status:'DONE',evidence:'Reviewed configuration and repeat test passed.'};
      const finish=content({...start,version:1,status:'CLOSED',root_cause_state:'CONFIRMED',root_cause:'Configuration regression verified using an authorized comparison.',permanent_solution:'Corrected configuration and repeated affected-task tests.',prevention:[prevention],request_id:randomUUID()});
      await service.saveIncident(agent,problem.id,finish);const history=await service.incidentHistory(agent,problem.id);assert.equal(history.items.length,2);assert.equal(history.items[1].snapshot.root_cause_state,'UNKNOWN');assert.equal(history.items[0].snapshot.status,'CLOSED');assert.equal((await service.readIncident(agent,problem.id)).incident_id,record);
      await assert.rejects(service.saveIncident(agent,record,content({kind:'PROBLEM',owner_unit_id:unit,version:5})),e=>e.statusCode===409);
      assert.equal((await service.incidentsForTicket(agent,own)).items.length,1);
    });
    await t.test('HTTP current role and CSRF prevent requester or forged identity access',async()=>{
      const sid=randomUUID(),csrf=randomUUID();sids.push(sid);await promisify(store.set.bind(store))(sid,{cookie:{expires:new Date(Date.now()+120000)},user:{id:end.id,role:'ADMIN'},csrfToken:csrf});const cookie=`${config.session.name}=${encodeURIComponent('s:'+signature.sign(sid,config.session.secret))}`;
      assert.equal((await request(app).get('/api/v1/incidents')).status,401);assert.equal((await request(app).get('/api/v1/incidents').set('Cookie',cookie)).status,403);assert.equal((await request(app).post('/api/v1/incidents').set('Cookie',cookie).send(content())).status,403);
      await db('users').where({id:agent.id}).update({role:'END_USER'});await assert.rejects(service.readIncident(agent,record),e=>e.statusCode===403);await db('users').where({id:agent.id}).update({role:'IT_AGENT'});
      assert.equal((await current(record)).version,5);
    });

    await t.test('history keeps stored events immutable while hiding a currently unauthorized source ticket',async()=>{
      await service.linkIncidentTicket(admin,record,link(privateTicket,(await current(record)).version));
      const detail=await service.readIncident(agent,record);assert.ok(!detail.links.some(row=>row.id===privateTicket));
      const raw=await db('incident_events').where({record_id:record,action:'LINKED'}).orderBy('id','desc').first();assert.equal((typeof raw.snapshot==='string'?JSON.parse(raw.snapshot):raw.snapshot).ticket_id,privateTicket);
      const hidden=(await service.incidentHistory(agent,record)).items.find(row=>row.id===raw.id);assert.equal(hidden.snapshot.ticket_id,undefined);assert.equal(hidden.snapshot.source_restricted,true);
      const allowed=(await service.incidentHistory(admin,record)).items.find(row=>row.id===raw.id);assert.equal(allowed.snapshot.ticket_id,privateTicket);
      await service.linkIncidentTicket(admin,record,link(privateTicket,(await current(record)).version,{linked:false}));
    });
    await t.test('affected staff reporter must still be the current reporter at inbox and dispatch',async()=>{
      const staffTicket=await ownTicket(admin,agent);await service.linkIncidentTicket(admin,record,link(staffTicket,(await current(record)).version));
      const input=publicIncidentUpdate({message:'Public staff reporter update only.',confirmed:true,version:(await current(record)).version,request_id:randomUUID()});await service.publishIncidentUpdate(admin,record,input);
      const notice=await db('notifications').where({ticket_id:staffTicket,recipient_id:admin.id,notification_type:'INCIDENT_UPDATE'}).first();assert.ok(notice);
      await db('tickets').where({id:staffTicket}).update({reporter_id:other.id});assert.ok(!(await getUserNotificationInbox(admin.id)).items.some(row=>row.id===notice.id));let sent=0;assert.equal((await processEmailOutbox(db,async()=>{sent++;},new Date(Date.now()+2000),notice.id)).skipped,1);assert.equal(sent,0);
      const second=await ownTicket(end,agent);await service.linkIncidentTicket(admin,record,link(second,(await current(record)).version));
      const next=publicIncidentUpdate({message:'One alert per affected person, even with multiple tickets.',confirmed:true,version:(await current(record)).version,request_id:randomUUID()});const result=await service.publishIncidentUpdate(admin,record,next);assert.equal(result.recipients,2);const retried=await service.publishIncidentUpdate(admin,record,next);assert.equal(retried.recipients,2);assert.equal(retried.replayed,true);
      assert.equal((await db('notifications').where('deduplication_key','like',`incident:${record}:${next.request_id}:%`)).length,2);
    });
    await t.test('managed-service candidates use explicit authorized links, not catalog IDs or hidden source records; future tickets excluded',async()=>{
      const {saveServiceStatus}=await import('../../src/services/serviceStatusService.js');const {serviceContent}=await import('../../src/validators/serviceStatusValidator.js');
      const managed=await saveServiceStatus(admin,null,serviceContent({name:'B08 managed service',description:'Synthetic only',diagnostic_category:'NETWORK',audience:'ALL',is_active:true,status:'UNKNOWN',status_note:'',unit_id:null,confirmed:false,version:0,request_id:randomUUID()}));managedServices.push(managed.id);
      await service.saveIncident(admin,record,content({it_service_id:managed.id,owner_unit_id:unit,version:(await current(record)).version}));
      const probe=await service.saveIncident(agent,null,content({title:'Explicit service probe',category_id:null,location:'',owner_unit_id:unit,it_service_id:managed.id}));records.push(probe.id);
      const hiddenSource=await service.saveIncident(admin,null,content({title:'Private admin service evidence',category_id:null,location:'',it_service_id:managed.id}));records.push(hiddenSource.id);await service.linkIncidentTicket(admin,hiddenSource.id,link(sameUnitTicket,1));
      const result=await service.incidentCandidates(agent,probe.id,{q:'nonmatchinguniquephrase',days:'7'});assert.ok(result.items.find(row=>row.id===own)?.reasons.includes('Dịch vụ đã được liên kết thủ công'));assert.ok(!result.items.some(row=>row.id===sameUnitTicket));
      const future=await ownTicket(end,agent,{created_at:new Date(Date.now()+86400000)});const all=await service.incidentCandidates(agent,record,{q:'Wi-Fi',days:'31'});assert.ok(!all.items.some(row=>row.id===future));
    });
  }finally{
    if(records.length){for(const id of records){const notices=await db('notifications').where('deduplication_key','like',`incident:${id}:%`).pluck('id');if(notices.length){await db('email_outbox').whereIn('notification_id',notices).delete();await db('notifications').whereIn('id',notices).delete();}}await db('incident_ticket_links').whereIn('record_id',records).delete();await db('incident_events').whereIn('record_id',records).delete();await db('audit_logs').where({entity_type:'incident'}).whereIn('entity_id',records).delete();for(const id of records)await db('incident_records').where({id}).delete();}
    if(managedServices.length){await db('it_service_history').whereIn('service_id',managedServices).delete();await db('audit_logs').where({entity_type:'it_service'}).whereIn('entity_id',managedServices.map(String)).delete();await db('it_services').whereIn('id',managedServices).delete();}
    if(tickets.length){await db('ticket_work_records').whereIn('ticket_id',tickets).delete();await db('tickets').whereIn('id',tickets).delete();}
    if(units.length){await db('support_unit_memberships').whereIn('unit_id',units).delete();await db('support_units').whereIn('id',units).delete();}if(category)await db('categories').where({id:category}).delete();if(sids.length)await db('sessions').whereIn('session_id',sids).delete();if(users.length)await db('users').whereIn('id',users).delete();await db.destroy();
  }
});
