import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCopilotAskInput} from '../../src/validators/copilotValidator.js';
import {assetContextProjection,diagnosticContextProjection,copilotTopic,knowledgeMatchesTopic,metricIntent} from '../../src/services/projectContextService.js';
import {askGroundedCopilot,resetCopilotGuardsForTests} from '../../src/services/copilotService.js';
const actor={id:991,role:'IT_AGENT'},triageSimulator=async()=>({priority:'P3'});
const context=()=>({actor_role:'IT_AGENT',knowledge:[],sources:[{kind:'SERVICE_STATUS',id:1,label:'Wi-Fi',href:'/service-status?service=1'}],services:[{id:1,name:'Wi-Fi',status:'UNKNOWN',confirmed_at:null,note:''}]});
test('context validator requires explicit typed choices and ticket scope',()=>{
  for(const body of [null,[],{prompt:'ticket',include_work:'true'},{prompt:'ticket',include_assets:true},{prompt:'ticket',diagnostic_session_id:'../x'},{prompt:'ticket',sql:'SELECT 1'}])assert.throws(()=>validateCopilotAskInput(body),{statusCode:400});
  assert.deepEqual(validateCopilotAskInput({prompt:' ticket ',ticket_id:3,use_ai:false,include_assets:true}),{prompt:'ticket',ticket_id:3,use_ai:false,include_assets:true});
  const period = {report_start:'2026-12-01',report_end:'2026-12-07'};
  assert.deepEqual(validateCopilotAskInput({prompt:'Báo cáo SLA',...period}),{prompt:'Báo cáo SLA',...period});
  assert.throws(()=>validateCopilotAskInput({prompt:'Báo cáo',...period,ticket_id:3}),{statusCode:400});
  assert.throws(()=>validateCopilotAskInput({prompt:'Báo cáo',...period,report_end:'2026-11-30'}),{statusCode:400});
  assert.equal(copilotTopic('Không đăng nhập được LMS'),'ACCESS');assert.equal(copilotTopic('máy in không hoạt động'),'PERIPHERAL');
  assert.equal(knowledgeMatchesTopic({title:'Máy in và thiết bị',body:'Kiểm tra nguồn và cáp'},'Tóm tắt ticket Wi-Fi, dữ kiện và bước kiểm tra'),false);
  assert.equal(knowledgeMatchesTopic({title:'Wi-Fi đang lỗi',body:'Đối chiếu VPN'},'Máy tính không kết nối được Wi-Fi'),true);
});
test('admin analytics intent recognizes team workload in English and Vietnamese',()=>{
  for(const prompt of ['Show team workload','workload by team','team capacity','Tải của đội đang phân bổ thế nào?','Tải của các đội','Tải của từng đội','Tải theo từng đội','Phân bổ tải theo đội'])assert.equal(metricIntent(prompt),true,prompt);
});
test('only the admin can request analysis for a report period', async()=>{
  const input=validateCopilotAskInput({prompt:'Báo cáo SLA',report_start:'2026-12-01',report_end:'2026-12-07',use_ai:true});
  await assert.rejects(askGroundedCopilot(actor,input,{triageSimulator:async()=>assert.fail('Must deny before fetching context')}),{statusCode:403});
});
test('provider projections omit serial, identity, note, device code and location',()=>{
  const row=assetContextProjection({id:3,asset_version:1,shared_by_name:'PRIVATE PERSON',snapshot:{asset_code:'PRIVATE CODE',serial_number:'PRIVATE SERIAL',owner_id:2,specifications:{memory:'8 GB',note:'PRIVATE NOTE',cpu:'CPU'}}});
  assert.equal(row.specifications.memory,'8 GB');assert.ok(!JSON.stringify(row).includes('PRIVATE'));
  const d=diagnosticContextProjection({id:'a'.repeat(32),user_id:9,context:{platform:'WINDOWS',location:'PRIVATE ROOM'},answers:[{key:'scope',value:'one'}],action_results:[]});
  assert.equal(d.platform,'WINDOWS');assert.ok(!JSON.stringify(d).includes('PRIVATE ROOM'));assert.ok(!('user_id'in d));
});
test('deterministic mode uses current facts and no provider/quota; generated cache cannot replace it',async()=>{
  resetCopilotGuardsForTests();let calls=0;const deps={contextLoader:async()=>context(),triageSimulator,geminiClient:async()=>{calls++;return{answer:'Explanation requiring review'};}};
  const ai=await askGroundedCopilot(actor,{prompt:'wifi',use_ai:true},deps);assert.equal(ai.ai_source,'gemini-grounded');
  const local=await askGroundedCopilot(actor,{prompt:'wifi',use_ai:false},deps);assert.equal(calls,1);assert.equal(local.ai_source,'context-rules');assert.match(local.ai_answer,/Chưa xác nhận/);assert.equal(local.provider_status,'not-requested');assert.equal(local.sources[0].kind,'SERVICE_STATUS');
  const omitted=await askGroundedCopilot(actor,{prompt:'wifi current status'},deps);assert.equal(calls,1);assert.equal(omitted.provider_status,'not-requested');
});
test('provider failure still returns actual sources/outcome and marks cause as unconfirmed',async()=>{
  resetCopilotGuardsForTests();const c={...context(),investigations:[{kind:'PROBLEM',title:'Network investigation',status:'INVESTIGATING',root_cause_state:'HYPOTHESIS',root_cause:'Possible cable issue'}]};
  const r=await askGroundedCopilot(actor,{prompt:'wifi',use_ai:true}, {triageSimulator,contextLoader:async()=>c,geminiClient:async()=>{throw Error('offline');}});
  assert.equal(r.ai_source,'knowledge-base-fallback');assert.match(r.ai_answer,/HYPOTHESIS/);assert.match(r.ai_answer,/Chưa xác nhận/);assert.equal(r.sources.length,1);
});
test('revoked source while provider waits denies old answer and subsequent cache access',async()=>{
  resetCopilotGuardsForTests();let revoked=false;
  const deps={triageSimulator,contextLoader:async()=>{if(revoked)throw Object.assign(Error('revoked'),{statusCode:404});return context();},geminiClient:async()=>{revoked=true;return{answer:'OLD PRIVATE FACTS'};}};
  await assert.rejects(askGroundedCopilot(actor,{prompt:'wifi',use_ai:true},deps),{statusCode:404});
  await assert.rejects(askGroundedCopilot(actor,{prompt:'wifi',use_ai:true},deps),{statusCode:404});
});
test('changed facts during provider wait discard generated answer; stale Admin role does not authorize metrics',async()=>{
  resetCopilotGuardsForTests();let status='UNKNOWN';const deps={triageSimulator,contextLoader:async()=>({...context(),services:[{name:'Wi-Fi',status}]}),geminiClient:async()=>{status='OUTAGE';return{answer:'OLD operational claim'};}};
  const r=await askGroundedCopilot(actor,{prompt:'wifi',use_ai:true},deps);assert.equal(r.ai_source,'context-rules');assert.match(r.ai_answer,/Gián đoạn/);assert.ok(!r.ai_answer.includes('OLD'));
  await assert.rejects(askGroundedCopilot({...actor,role:'ADMIN'},{prompt:'KPI Helpdesk'},{triageSimulator,contextLoader:async()=>({actor_role:'END_USER'})}),{statusCode:403});
});
test('deferred triage cannot reuse cached authorization after revocation',async()=>{
  resetCopilotGuardsForTests();let deny=false,calls=0;
  const contextLoader=async()=>{if(deny)throw Object.assign(Error('revoked'),{statusCode:404});return context();};
  const geminiClient=async()=>{calls++;return{answer:'Previously private'};};
  await askGroundedCopilot(actor,{prompt:'wifi',use_ai:true},{triageSimulator,contextLoader,geminiClient});
  await assert.rejects(askGroundedCopilot(actor,{prompt:'wifi',use_ai:true},{contextLoader,geminiClient,triageSimulator:async()=>{deny=true;return{priority:'P3'};}}),{statusCode:404});assert.equal(calls,1);
});
test('demotion during triage cannot return staff routing preview under the new role',async()=>{
  resetCopilotGuardsForTests();let demoted=false,calls=0;
  await assert.rejects(askGroundedCopilot(actor,{prompt:'wifi',use_ai:true},{triageSimulator:async()=>{demoted=true;return{routing_preview:{eligible_agent_count:9,matched_unit_ids:[1]}};},contextLoader:async()=>({actor_role:demoted?'END_USER':'IT_AGENT'}),geminiClient:async()=>{calls++;return{answer:'unsafe stale preview'};}}),{statusCode:403,code:'COPILOT_ROLE_CHANGED'});assert.equal(calls,0);
});
test('concurrent provider misses are bounded globally and per actor without queuing',async()=>{
  resetCopilotGuardsForTests();let release,calls=0;const gate=new Promise(r=>release=r);
  const deps={triageSimulator,contextLoader:async()=>context(),geminiClient:async()=>{calls++;await gate;return{answer:'Safe explanation'};}};
  const a=askGroundedCopilot(actor,{prompt:'wifi A',use_ai:true},deps);
  while(calls<1)await new Promise(r=>setImmediate(r));
  const same=await askGroundedCopilot(actor,{prompt:'wifi B',use_ai:true},deps);assert.equal(same.provider_status,'busy');
  const b=askGroundedCopilot({...actor,id:992},{prompt:'wifi C',use_ai:true},deps);while(calls<2)await new Promise(r=>setImmediate(r));
  const full=await askGroundedCopilot({...actor,id:993},{prompt:'wifi D',use_ai:true},deps);assert.equal(full.provider_status,'busy');assert.equal(calls,2);
  release();await Promise.all([a,b]);
});
