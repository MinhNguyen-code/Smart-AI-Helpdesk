import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {promisify} from 'node:util';
import signature from 'cookie-signature';
import request from 'supertest';
import knex from 'knex';
import app from '../../src/app.js';
import config from '../../src/config/index.js';
import {db} from '../../src/db/index.js';
import {DatabaseSessionStore} from '../../src/db/sessionStore.js';
import {createDatabaseConfig} from '../../../knexfile.js';
import {diagnosticMetrics,readDiagnostic,saveDiagnostic,validateDiagnostic} from '../../src/services/diagnosticService.js';
import {createTicketForUser,getTicketDetailForUser} from '../../src/services/ticketService.js';
test('diagnostics persist factual provenance and atomically attach scoped ticket evidence',{skip:process.env.RUN_IMPROVEMENT_INTEGRATION!=='1'},async t=>{
 assert.equal(config.nodeEnv,'test');assert.equal(config.db.name,'smart_it_helpdesk_new_test');assert.equal(config.db.port,13307);const[[identity]]=await db.raw('SELECT @@datadir AS dir,@@port AS port,CURRENT_USER() AS account');assert.equal(identity.port,13307);assert.equal(identity.account,'sih_new_test@127.0.0.1');assert.equal(path.resolve(identity.dir).toLowerCase(),path.resolve(process.env.ISOLATED_IMPROVEMENT_DATADIR).toLowerCase());assert.ok(path.resolve(identity.dir).toLowerCase().startsWith(path.resolve('work/production-improvements/mysql-').toLowerCase()));
 const migrator=knex(createDatabaseConfig('test','migration'));try{await migrator.migrate.latest();}finally{await migrator.destroy();}
 const users=[],diagnostics=[],tickets=[],sids=[],store=new DatabaseSessionStore();let category,id;
 async function actor(role){const[userId]=await db('users').insert({role,email:`diag-${randomUUID()}@example.invalid`,full_name:'Diagnostic synthetic '+role,is_active:true});users.push(userId);return db('users').where({id:userId}).first();}
 const end=await actor('END_USER'),other=await actor('END_USER'),agent=await actor('IT_AGENT'),outsider=await actor('IT_AGENT'),admin=await actor('ADMIN');
 const input=validateDiagnostic({category:'NETWORK',symptoms:'Synthetic network report, no credentials',answers:[{question_id:'scope',choice:'one'},{question_id:'http',choice:'fail'}],outcome:'UNRESOLVED',context:{device:'LAPTOP',platform:'WINDOWS',started:'TODAY',location:'Synthetic lab'},action_results:[{key:'link',result:'NO_CHANGE',note:'Cable checked; still cannot open lab page.'}],evidence:[{title:'HTTP observation',detail:'HTTP 503 in browser; not a cause verification.',at:'2026-12-03T00:00:00Z'}],request_id:randomUUID()});
 try{
  [category]=await db('categories').insert({name:'Diagnostic '+randomUUID()});
  await t.test('save retries once, records only client provenance and rejects reused UUID for changed facts',async()=>{
   const a=await saveDiagnostic(end,input),b=await saveDiagnostic(end,input);id=a.id;diagnostics.push(id);assert.equal(a.id,b.id);assert.equal(b.replayed,true);assert.equal((await db('diagnostic_sessions').where({id})).length,1);const row=await readDiagnostic(end,id);assert.equal(row.evidence[0].source,'CLIENT_REPORTED_NOT_INDEPENDENTLY_VERIFIED');assert.match(row.report,/UNKNOWN/);assert.match(row.report,/Nguyên nhân đã xác minh: chưa có/);await assert.rejects(saveDiagnostic(end,{...input,symptoms:'Changed facts'}),e=>e.statusCode===409);
  });
  await t.test('unlinked reports are private, including against arbitrary Admin reads',async()=>{for(const actor of [other,agent,admin])await assert.rejects(readDiagnostic(actor,id),e=>e.statusCode===404);});
  await t.test('context and attempts survive reload and old immutable sessions retry after upgrade',async()=>{
   const row=await readDiagnostic(end,id);assert.equal(row.context.location,'Synthetic lab');assert.equal(row.action_results[0].result,'NO_CHANGE');assert.match(row.report,/Cable checked/);
   const legacy={...input,context:{},action_results:[],request_id:randomUUID()};const saved=await saveDiagnostic(end,legacy);diagnostics.push(saved.id);const{context,action_results,...oldPayload}=legacy;const oldHash=createHash('sha256').update(JSON.stringify(oldPayload)).digest('hex');await db('diagnostic_sessions').where({id:saved.id}).update({context:null,action_results:null,payload_hash:oldHash,report:'Immutable original pre-upgrade report',rule_version:'2026-12-03.1'});
   assert.equal((await saveDiagnostic(end,legacy)).replayed,true);assert.equal((await readDiagnostic(end,saved.id)).report,'Immutable original pre-upgrade report');await assert.rejects(saveDiagnostic(end,{...legacy,context:{device:'PHONE'}}),e=>e.statusCode===409);
  });
  let ticket,requestId=randomUUID();const fields=()=>({title:'Diagnostic acceptance',description:'Reporter-approved diagnostic report',impact:'individual',category_id:category,request_id:requestId,diagnostic_session_id:id});
  await t.test('invalid ticket write leaves session unlinked; another reporter cannot attach it',async()=>{
   await assert.rejects(createTicketForUser(end,{...fields(),category_id:2147483647}),e=>e.statusCode===400);assert.equal((await db('diagnostic_sessions').where({id}).first()).ticket_id,null);await assert.rejects(createTicketForUser(other,fields()),e=>e.statusCode===404);
  });
  await t.test('ticket creation links evidence in the same transaction and request replay creates no duplicate',async()=>{
   ticket=await createTicketForUser(end,fields());tickets.push(ticket.id);assert.equal((await db('diagnostic_sessions').where({id}).first()).ticket_id,ticket.id);const replay=await createTicketForUser(end,fields());assert.equal(replay.id,ticket.id);assert.equal(replay._replayed,true);
   const detail=await getTicketDetailForUser(end,ticket.id);assert.equal(detail.diagnostic.id,id);assert.match(detail.diagnostic.report,/HTTP 503/);await assert.rejects(createTicketForUser(end,{...fields(),request_id:randomUUID()}),e=>e.code==='DIAGNOSTIC_ALREADY_LINKED');
  });
  await t.test('linked report follows current ticket scope and revoked assignee loses access',async()=>{
   await db('tickets').where({id:ticket.id}).update({assignee_id:agent.id});assert.equal((await readDiagnostic(agent,id)).ticket_id,ticket.id);await assert.rejects(readDiagnostic(outsider,id),e=>e.statusCode===404);await assert.rejects(readDiagnostic(other,id),e=>e.statusCode===404);
   await db('tickets').where({id:ticket.id}).update({assignee_id:outsider.id});await assert.rejects(readDiagnostic(agent,id),e=>e.statusCode===404);assert.equal((await readDiagnostic(outsider,id)).ticket_id,ticket.id);
  });
  await t.test('concurrent identical ticket requests waiting on one diagnostic replay the committed ticket',async()=>{
   const saved=await saveDiagnostic(end,{...input,request_id:randomUUID()});diagnostics.push(saved.id);
   const concurrentFields={...fields(),request_id:randomUUID(),diagnostic_session_id:saved.id};
   const lock=await db.transaction();await lock('diagnostic_sessions').where({id:saved.id}).forUpdate().first();
   let reads=0,release;const bothRead=new Promise(resolve=>{release=resolve;});
   const observe=(_result,query)=>{if(query.sql.includes('from `tickets` where `ticket_code`')&&query.sql.includes('`reporter_id`')&&++reads>=2)release();};
   db.on('query-response',observe);const a=createTicketForUser(end,concurrentFields),b=createTicketForUser(end,concurrentFields);let timer;
   try{await Promise.race([bothRead,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Concurrent requests did not reach ticket lookup')),5000);})]);}
   finally{clearTimeout(timer);db.removeListener('query-response',observe);await lock.commit();}
   const results=await Promise.all([a,b]);assert.equal(results[0].id,results[1].id);tickets.push(results[0].id);assert.equal(results.filter(row=>row._replayed).length,1);
   await assert.rejects(createTicketForUser(end,{...concurrentFields,request_id:randomUUID()}),error=>error.code==='DIAGNOSTIC_ALREADY_LINKED');
  });
  await t.test('analytics use real outcomes, defined denominator and exclude NOT_TRIED',async()=>{
   for(const outcome of ['RESOLVED','NOT_TRIED']){const result=await saveDiagnostic(end,{...input,outcome,request_id:randomUUID()});diagnostics.push(result.id);}
   const data=await diagnosticMetrics({});const denominator=(data.counts.RESOLVED||0)+(data.counts.UNRESOLVED||0);assert.equal(data.self_service_resolution_percent,denominator?Math.round((data.counts.RESOLVED||0)/denominator*1000)/10:null);assert.match(data.formula,/NOT_TRIED excluded/);
  });
  await t.test('HTTP requires CSRF, keeps sessions scoped and metrics Admin-only',async()=>{
   const sid=randomUUID(),token=randomUUID();sids.push(sid);await promisify(store.set.bind(store))(sid,{cookie:{expires:new Date(Date.now()+120000)},user:{id:end.id,role:'ADMIN'},csrfToken:token});const cookie=`${config.session.name}=${encodeURIComponent('s:'+signature.sign(sid,config.session.secret))}`;
   assert.equal((await request(app).post('/api/v1/diagnostics/sessions').set('Cookie',cookie).send(input)).status,403);assert.equal((await request(app).get('/api/v1/diagnostics/metrics').set('Cookie',cookie)).status,403);const response=await request(app).get('/api/v1/diagnostics/sessions').set('Cookie',cookie);assert.equal(response.status,200);assert.ok(response.body.items.every(row=>!row.report));
   const suggestions=await request(app).get('/api/v1/diagnostics/suggestions?category=NETWORK').set('Cookie',cookie);assert.equal(suggestions.status,200);assert.ok(suggestions.body.items.length<=3);assert.ok(suggestions.body.items.every(row=>row.body.length<=1800));assert.equal((await request(app).get('/api/v1/diagnostics/suggestions?category=__proto__').set('Cookie',cookie)).status,400);
  });
 }finally{
  if(diagnostics.length)await db('diagnostic_sessions').whereIn('id',diagnostics).delete();for(const ticketId of tickets){await db('notifications').where('ticket_id',ticketId).delete();await db('ticket_history').where('ticket_id',ticketId).delete();await db('audit_logs').where({entity_type:'ticket',entity_id:String(ticketId)}).delete();await db('tickets').where('id',ticketId).delete();}if(category)await db('categories').where('id',category).delete();if(sids.length)await db('sessions').whereIn('session_id',sids).delete();if(users.length)await db('users').whereIn('id',users).delete();await db.destroy();
 }
});
