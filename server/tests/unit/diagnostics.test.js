import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {diagnosticFlows,evaluateDiagnostic} from '../../../shared/diagnosticRules.js';
import {diagnosticId,diagnosticReport,validateDiagnostic} from '../../src/services/diagnosticService.js';
import {parseGuideSteps,suggestDiagnosticScenarios} from '../../../shared/selfHelpRecipes.js';
test('all seven domains and every decision-tree branch terminate with hypotheses, never verified causes',()=>{
 assert.equal(Object.keys(diagnosticFlows).length,7);let count=0;
 for(const category of Object.keys(diagnosticFlows)){
  function visit(answers){const step=evaluateDiagnostic(category,answers);if(step.question){for(const option of step.question.choices)visit([...answers,{question_id:step.question.id,choice:option.value}]);}else{count++;assert.ok(step.result.hypothesis);assert.equal(step.result.verified_cause,null);assert.ok(step.result.steps.length);assert.ok(step.trace.every(row=>row.source==='USER_PROVIDED'));}}
  visit([]);
 }
 assert.ok(count>=40);
});
test('invalid branches, extra answers and prototype domain keys cannot forge an engine result',()=>{
 assert.throws(()=>evaluateDiagnostic('__proto__',[]));assert.throws(()=>evaluateDiagnostic('NETWORK',[{question_id:'http',choice:'pass'}]));assert.throws(()=>evaluateDiagnostic('HARDWARE',[{question_id:'hazard',choice:'yes'},{question_id:'kind',choice:'power'}]));
});
test('safety escalation cannot be self-certified resolved; evidence is explicitly client-reported',()=>{
 const base={category:'HARDWARE',symptoms:'Pin phồng',answers:[{question_id:'hazard',choice:'yes'}],outcome:'RESOLVED',request_id:randomUUID()};assert.throws(()=>validateDiagnostic(base));
 const input=validateDiagnostic({...base,outcome:'UNRESOLVED',evidence:[{title:'Browser result',detail:'password=never-share',at:'2026-12-03T00:00:00Z'}]});assert.equal(input.evidence[0].source,'CLIENT_REPORTED_NOT_INDEPENDENTLY_VERIFIED');assert.ok(!input.evidence[0].detail.includes('never-share'));assert.match(diagnosticReport(input,'abc'),/chưa có/);
 assert.throws(()=>validateDiagnostic({...base,outcome:'UNRESOLVED',evidence:[{title:'Fake',detail:'ok',at:'2026-12-03',source:'VERIFIED'}]}));
});
test('diagnostic writes reject incomplete flow, oversized inputs, forged identity and invalid UUID',()=>{
 const base={category:'NETWORK',symptoms:'Mất mạng',answers:[{question_id:'scope',choice:'one'},{question_id:'http',choice:'fail'}],outcome:'NOT_TRIED',request_id:randomUUID()};
 assert.equal(validateDiagnostic(base).outcome,'NOT_TRIED');for(const extra of [{answers:[]},{symptoms:'x'.repeat(1001)},{user_id:1},{request_id:'not-a-uuid'},{verified_cause:'DNS'}])assert.throws(()=>validateDiagnostic({...base,...extra}));
 assert.throws(()=>diagnosticId('../ticket'));assert.equal(diagnosticId('a'.repeat(32)),'a'.repeat(32));
});

test('actions match the selected device, and guides preserve every line within bounded steps',()=>{
 for(const kind of ['printer','media','usb']){const flow=evaluateDiagnostic('PERIPHERAL',[{question_id:'kind',choice:kind},{question_id:'connected',choice:'no'}]);assert.ok(flow.result.actions.length>=2);if(kind==='printer'){assert.ok(!flow.result.actions.some(row=>row.tool));assert.ok(flow.result.sources.every(row=>row.title.includes('máy in')));}if(kind==='usb')assert.ok(flow.result.actions.some(row=>row.tool==='keyboard'));}
 const body=Array.from({length:20},(_,i)=>`${i+1}. UNIQUE_STEP_${i}`).join('\n');const steps=parseGuideSteps(body);assert.ok(steps.length<=16);for(let i=0;i<20;i++)assert.ok(steps.join('\n').includes(`UNIQUE_STEP_${i}`));
 assert.equal(suggestDiagnosticScenarios('Máy in không nhận lệnh')[0].id,'printer');assert.equal(suggestDiagnosticScenarios('wifi')[0].id,'wifi');assert.equal(suggestDiagnosticScenarios('x'.repeat(1400)).length,0);
});
test('manual attempts and device context are validated, redacted and never certified as a cause',()=>{
 const base={category:'NETWORK',symptoms:'Mất mạng',answers:[{question_id:'scope',choice:'one'},{question_id:'http',choice:'fail'}],outcome:'UNRESOLVED',request_id:randomUUID(),context:{device:'LAPTOP',platform:'WINDOWS',started:'TODAY',location:'Lab A'},action_results:[{key:'link',result:'NO_CHANGE',note:'password=secret-value'}]};
 const value=validateDiagnostic(base),report=diagnosticReport(value,'synthetic');assert.equal(value.action_results[0].result,'NO_CHANGE');assert.ok(!report.includes('secret-value'));assert.ok(report.includes('\n'));assert.ok(!report.includes('\\n'));assert.match(report,/Lab A/);assert.match(report,/Đã thử, vẫn lỗi/);assert.match(report,/Nguyên nhân đã xác minh: chưa có/);
 for(const extra of [{context:{platform:'ARBITRARY'}},{context:{ip:'private'}},{action_results:[{key:'made_up',result:'HELPED'}]},{action_results:[{key:'link',result:'VERIFIED'}]},{action_results:[{key:'link',result:'NO_CHANGE'},{key:'link',result:'HELPED'}]},{action_results:[{key:'link',result:'NO_CHANGE',note:'x'.repeat(501)}]}])assert.throws(()=>validateDiagnostic({...base,...extra}));
});
