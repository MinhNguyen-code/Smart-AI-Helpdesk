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
import {loadCopilotContext,copilotContextOptions} from '../../src/services/copilotContextService.js';
import {askGroundedCopilot,resetCopilotGuardsForTests} from '../../src/services/copilotService.js';
import {saveAsset,shareAssetToTicket} from '../../src/services/assetService.js';
import {assetContent,assetShare} from '../../src/validators/assetValidator.js';
import {saveDiagnostic,validateDiagnostic} from '../../src/services/diagnosticService.js';

test('B11 actual MySQL role-scoped context, opt-in provenance and revocation',{skip:process.env.RUN_IMPROVEMENT_INTEGRATION!=='1'},async t=>{
  assert.equal(config.nodeEnv,'test');assert.equal(config.db.name,'smart_it_helpdesk_new_test');assert.equal(config.db.port,13307);
  const[[identity]]=await db.raw('SELECT @@datadir AS dir,@@port AS port,CURRENT_USER() AS account');assert.equal(identity.port,13307);assert.equal(identity.account,'sih_new_test@127.0.0.1');assert.equal(path.resolve(identity.dir).toLowerCase(),path.resolve(process.env.ISOLATED_IMPROVEMENT_DATADIR).toLowerCase());assert.ok(path.resolve(identity.dir).toLowerCase().startsWith(path.resolve('work/production-improvements/mysql-').toLowerCase()));
  const migrator=knex(createDatabaseConfig('test','migration'));try{await migrator.migrate.latest();}finally{await migrator.destroy();}
  const users=[],tickets=[],assets=[],services=[],runbooks=[],records=[],diagnostics=[],sids=[],store=new DatabaseSessionStore();
  const tag=randomUUID().slice(0,8);let ticket,personal,diagnostic;
  async function actor(role){const[id]=await db('users').insert({role,email:`b11-${randomUUID()}@example.invalid`,full_name:'B11 synthetic '+role,is_active:true});users.push(id);return{id,role};}
  const admin=await actor('ADMIN'),agent=await actor('IT_AGENT'),end=await actor('END_USER'),other=await actor('END_USER');
  const contextLoader=(user,input)=>loadCopilotContext(user,input,db),triageSimulator=async()=>({priority:'P3'});
  try{
    [ticket]=await db('tickets').insert({ticket_code:randomUUID().replaceAll('-',''),title:'B11 Wi-Fi '+tag,description:'Public symptom contact synthetic@example.invalid',reporter_id:end.id,assignee_id:agent.id,status:'IN_PROGRESS'});tickets.push(ticket);
    await db('ticket_comments').insert([{ticket_id:ticket,author_id:end.id,visibility:'public',message:'PUBLIC_OBSERVATION'},{ticket_id:ticket,author_id:agent.id,visibility:'internal',message:'PRIVATE_INTERNAL_OBSERVATION'}]);
    await db('ticket_work_records').insert({ticket_id:ticket,template_key:'GENERAL',diagnosis:'PRIVATE_DIAGNOSIS',root_cause:'Hypothesis only',actions_taken:'Inspected cable',verification:'Still fails',public_summary:'Public handoff',follow_up:'Review connection',location:'PRIVATE_ROOM',asset_label:'PRIVATE_DEVICE_CODE',checks:'[]',updated_by:agent.id});
    for(const audience of ['ALL','STAFF']){const uuid=randomUUID();const[id]=await db('it_services').insert({name:'B11 '+audience+' Wi-Fi '+tag,diagnostic_category:'NETWORK',audience,status:'UNKNOWN',created_by:admin.id,create_request_id:uuid,last_request_id:uuid,creation_hash:'a'.repeat(64),payload_hash:'a'.repeat(64)});services.push(id);}
    const definition={name:'B11 WiFi published '+tag,applicability:'Wi-Fi synthetic network',steps:[{title:'Compare connection',instruction:'Read only, do not reset router',kind:'CHECK'}]};
    const[rid]=await db('runbooks').insert({name:'PRIVATE_DRAFT',definition:JSON.stringify({...definition,name:'PRIVATE_DRAFT'}),current_revision:2,request_key:randomUUID(),creation_hash:'a'.repeat(64),updated_by:admin.id});runbooks.push(rid);
    await db('runbook_revisions').insert([{runbook_id:rid,revision:1,definition:JSON.stringify(definition),author_id:admin.id},{runbook_id:rid,revision:2,definition:JSON.stringify({...definition,name:'PRIVATE_DRAFT'}),author_id:admin.id}]);await db('runbooks').where({id:rid}).update({published_revision:1});
    for(const owner of [agent,admin]){const id=randomUUID();records.push(id);await db('incident_records').insert({id,kind:'PROBLEM',title:'B11 investigation '+owner.role,summary:'Synthetic',owner_id:owner.id,root_cause_state:'HYPOTHESIS',root_cause:'Possible cable issue',workaround:'Use approved connection',permanent_solution:'Not verified',prevention:'[]',created_by:owner.id,creation_hash:'a'.repeat(64)});await db('incident_ticket_links').insert({record_id:id,ticket_id:ticket,linked_by:admin.id});}
    const created=await saveAsset(end,null,assetContent({ownership:'PERSONAL',asset_code:'PRIVATE_CODE',name:'PRIVATE_NAME',type:'LAPTOP',support_unit_id:null,status:'IN_USE',serial_number:'PRIVATE_SERIAL',specifications:{manufacturer:'Synthetic',model:'Model',cpu:'CPU',memory:'8 GB',storage:'256 GB',os:'Windows',note:'PRIVATE_DEVICE_NOTE'},purchased_on:null,warranty_until:null,is_archived:false,version:0,request_id:randomUUID()}),db);personal=created.id;assets.push(personal);
    await shareAssetToTicket(end,ticket,assetShare({asset_id:personal,asset_version:1,include_specs:true,include_serial:true,confirmed:true,request_id:randomUUID()}),db);
    diagnostic=(await saveDiagnostic(end,validateDiagnostic({category:'NETWORK',symptoms:'Cannot open Wi-Fi page',answers:[{question_id:'scope',choice:'one'},{question_id:'http',choice:'fail'}],outcome:'UNRESOLVED',context:{platform:'WINDOWS',location:'PRIVATE_ROOM'},action_results:[{key:'link',result:'NO_CHANGE',note:'Cable checked'}],evidence:[],request_id:randomUUID()}),db)).id;diagnostics.push(diagnostic);
    await db('diagnostic_sessions').where({id:diagnostic}).update({ticket_id:ticket});

    await t.test('default End User context contains only public sources and no private device/report data',async()=>{
      const c=await contextLoader(end,{prompt:'Wi-Fi',ticket_id:ticket});const text=JSON.stringify(c);
      assert.ok(text.includes('PUBLIC_OBSERVATION'));assert.ok(!text.includes('PRIVATE_'));assert.equal(c.assets,undefined);assert.equal(c.diagnostic,undefined);assert.equal(c.runbooks,undefined);assert.equal(c.analytics,undefined);
      assert.ok(c.services.some(r=>r.id===services[0]));assert.ok(!c.services.some(r=>r.id===services[1]));assert.equal(c.services.find(r=>r.id===services[0]).status,'UNKNOWN');assert.ok(!text.includes('synthetic@example.invalid'));
    });
    await t.test('selected snapshots/report retain versioned observations but omit identifiers and private location',async()=>{
      const c=await contextLoader(end,{prompt:'Wi-Fi',ticket_id:ticket,include_assets:true,diagnostic_session_id:diagnostic});
      assert.equal(c.assets[0].specifications.memory,'8 GB');assert.equal(c.diagnostic.actions[0].result,'NO_CHANGE');assert.equal(c.diagnostic.outcome,'UNRESOLVED');assert.ok(c.diagnostic.rule_version);assert.ok(!JSON.stringify(c).includes('PRIVATE_'));
      assert.ok(c.sources.some(r=>r.kind==='ASSET_SNAPSHOT'));await assert.rejects(contextLoader(other,{prompt:'Wi-Fi',diagnostic_session_id:diagnostic}),{statusCode:404});await assert.rejects(contextLoader(other,{prompt:'Wi-Fi',ticket_id:ticket}),{statusCode:404});
      assert.equal((await copilotContextOptions(agent,{ticket_id:String(ticket)},db)).items[0].id,diagnostic);await assert.rejects(copilotContextOptions(other,{ticket_id:String(ticket)},db),{statusCode:404});
    });
    await t.test('staff context is explicitly enabled and source permissions remain separate',async()=>{
      const plain=await contextLoader(agent,{prompt:'Wi-Fi',ticket_id:ticket});assert.ok(!JSON.stringify(plain).includes('PRIVATE_INTERNAL'));assert.ok(!plain.work);
      const c=await contextLoader(agent,{prompt:'Wi-Fi',ticket_id:ticket,include_work:true,include_investigations:true});assert.equal(c.work.diagnosis,'PRIVATE_DIAGNOSIS');assert.ok(JSON.stringify(c).includes('PRIVATE_INTERNAL_OBSERVATION'));assert.ok(!JSON.stringify(c).includes('PRIVATE_ROOM'));assert.equal(c.investigations.length,1);assert.equal(c.investigations[0].root_cause_state,'HYPOTHESIS');
      assert.ok(c.runbooks.some(r=>r.id===rid&&r.name===definition.name));assert.ok(!JSON.stringify(c.runbooks).includes('PRIVATE_DRAFT'));
      await assert.rejects(contextLoader(end,{prompt:'ticket',ticket_id:ticket,include_work:true}),{statusCode:403});await assert.rejects(contextLoader(end,{prompt:'ticket',ticket_id:ticket,include_investigations:true}),{statusCode:403});
    });
    await t.test('Admin receives real metrics only for analytics intent and no private asset inventory',async()=>{
      const ordinary=await contextLoader(admin,{prompt:'Wi-Fi'});assert.equal(ordinary.analytics,undefined);assert.equal(ordinary.assets,undefined);
      const c=await contextLoader(admin,{prompt:'KPI Helpdesk'});assert.ok(c.analytics.summary.total>=1);assert.ok(c.analytics.range.start);assert.ok(c.sources.some(r=>r.kind==='ANALYTICS'));
      await assert.rejects(contextLoader({...end,role:'ADMIN'},{prompt:'ticket',ticket_id:ticket,include_work:true}),{statusCode:403});
    });
    await t.test('cache and waiting provider both reauthorize real revoked ticket access',async()=>{
      resetCopilotGuardsForTests();const input={prompt:'Wi-Fi ticket',ticket_id:ticket,include_work:true,use_ai:true};
      const deps={triageSimulator,contextLoader,geminiClient:async()=>({answer:'Private authorized draft'})};await askGroundedCopilot(agent,input,deps);
      await db('tickets').where({id:ticket}).update({assignee_id:null});await assert.rejects(askGroundedCopilot(agent,input,deps),e=>[403,404].includes(e.statusCode));await db('tickets').where({id:ticket}).update({assignee_id:agent.id});resetCopilotGuardsForTests();
      await assert.rejects(askGroundedCopilot(agent,input,{...deps,geminiClient:async()=>{await db('tickets').where({id:ticket}).update({assignee_id:null});return{answer:'OLD PRIVATE DRAFT'};}}),e=>[403,404].includes(e.statusCode));await db('tickets').where({id:ticket}).update({assignee_id:agent.id});
    });
    await t.test('AI unavailable core response is useful and makes no ticket/work/asset mutation',async()=>{
      resetCopilotGuardsForTests();const before=await db('tickets').where({id:ticket}).first();const input={prompt:'Wi-Fi ticket',ticket_id:ticket,include_assets:true,use_ai:true};
      const result=await askGroundedCopilot(end,input,{triageSimulator,contextLoader,geminiClient:async()=>{throw Error('offline');}});assert.equal(result.ai_source,'knowledge-base-fallback');assert.match(result.ai_answer,/Chưa xác nhận/);assert.match(result.ai_answer,/8 GB/);assert.deepEqual(await db('tickets').where({id:ticket}).first(),before);
      await db('runbooks').where({id:rid}).update({archived:true});assert.ok(!(await contextLoader(agent,{prompt:'Wi-Fi'})).runbooks.some(r=>r.id===rid));
    });
    await t.test('HTTP requires auth/CSRF, accepts only scoped metadata and defaults to local rules',async()=>{
      const sid=randomUUID(),csrf=randomUUID();sids.push(sid);await promisify(store.set.bind(store))(sid,{cookie:{expires:new Date(Date.now()+120000)},user:end,csrfToken:csrf});const cookie=`${config.session.name}=${encodeURIComponent('s:'+signature.sign(sid,config.session.secret))}`;
      assert.equal((await request(app).get('/api/v1/copilot/context-options')).status,401);
      assert.equal((await request(app).post('/api/v1/copilot/ask').set('Cookie',cookie).send({prompt:'Wi-Fi'})).status,403);
      const response=await request(app).post('/api/v1/copilot/ask').set('Cookie',cookie).set('Origin',config.clientUrl).set('X-CSRF-Token',csrf).send({prompt:'Wi-Fi',ticket_id:ticket,include_assets:true});assert.equal(response.status,200,JSON.stringify(response.body));assert.equal(response.body.provider_status,'not-requested');assert.equal(response.body.ai_source,'context-rules');assert.ok(!JSON.stringify(response.body).includes('PRIVATE_SERIAL'));
      await db('users').where({id:end.id}).update({is_active:false});assert.equal((await request(app).get('/api/v1/copilot/context-options').set('Cookie',cookie)).status,401);
    });
  }finally{
    if(diagnostics.length)await db('diagnostic_sessions').whereIn('id',diagnostics).delete();
    if(records.length){await db('incident_ticket_links').whereIn('record_id',records).delete();await db('incident_records').whereIn('id',records).delete();}
    if(tickets.length){await db('ticket_asset_snapshots').whereIn('ticket_id',tickets).delete();await db('ticket_work_records').whereIn('ticket_id',tickets).delete();await db('ticket_comments').whereIn('ticket_id',tickets).delete();await db('audit_logs').where({entity_type:'ticket'}).whereIn('entity_id',tickets.map(String)).delete();await db('tickets').whereIn('id',tickets).delete();}
    if(assets.length){await db('asset_events').whereIn('asset_id',assets).delete();await db('audit_logs').where({entity_type:'asset'}).whereIn('entity_id',assets).delete();await db('assets').whereIn('id',assets).delete();}
    if(runbooks.length){await db('runbooks').whereIn('id',runbooks).update({published_revision:null});await db('runbook_revisions').whereIn('runbook_id',runbooks).delete();await db('runbooks').whereIn('id',runbooks).delete();}
    if(services.length)await db('it_services').whereIn('id',services).delete();if(sids.length)await db('sessions').whereIn('session_id',sids).delete();if(users.length)await db('users').whereIn('id',users).delete();await db.destroy();
  }
});
