import test from 'node:test';
import assert from 'node:assert/strict';
import {workTemplates,workReadiness,templateForTicket} from '../../src/policies/ticketWorkPolicy.js';
import {validateWorkInput,validateWorkEntry} from '../../src/validators/ticketWorkValidator.js';
const complete=()=>({version:0,ticket_version:1,template_key:'NETWORK',diagnosis:'Đã kiểm tra hai thiết bị trong phòng.',root_cause:'DNS trên thiết bị cấu hình sai.',actions_taken:'Khôi phục DNS theo cấu hình được duyệt.',verification:'Đã thử truy cập LMS trên thiết bị bị lỗi.',public_summary:'Kết nối đã khôi phục; mời bạn kiểm tra lại.',checks:workTemplates.NETWORK.checks.map(row=>({key:row.key,result:'DONE',note:''}))});
test('work readiness requires recorded diagnosis, action, verification and handover; verification cannot be skipped',()=>{
 assert.equal(workReadiness(null).ready,false);assert.equal(workReadiness(complete()).ready,true);
 const value=complete();value.checks.find(row=>row.key==='verify').result='NOT_APPLICABLE';assert.equal(workReadiness(value).ready,false);
 value.checks.find(row=>row.key==='verify').result='DONE';value.actions_taken='';assert.equal(workReadiness(value).ready,false);
});
test('work inputs reject impersonation/extra fields, unknown or repeated checklist keys and oversized data',()=>{
 assert.throws(()=>validateWorkInput({...complete(),sender_id:1}));
 const value=complete();value.checks[1].key=value.checks[0].key;assert.throws(()=>validateWorkInput(value));
 assert.throws(()=>validateWorkInput({...complete(),diagnosis:'x'.repeat(4001)}));
 assert.throws(()=>validateWorkEntry({ticket_version:1,entry_type:'FAKE',body:'hello',client_message_id:crypto.randomUUID()}));
});
test('non-applicable checks need reasons, credential-looking content is redacted before persistence',()=>{
 const value=complete();value.checks[0]={key:'scope',result:'NOT_APPLICABLE',note:''};assert.equal(workReadiness(value).ready,false);
 value.checks[0].note='Không có thiết bị phụ để đối chiếu';assert.equal(workReadiness(value).ready,true);
 value.diagnosis='password=some-secret';assert.ok(!validateWorkInput(value).diagnosis.includes('some-secret'));
});
test('curated procedures are selected from real category/unit, never claim performed checks',()=>{
 assert.equal(templateForTicket({},'Mạng & Kết nối'),'NETWORK');assert.equal(templateForTicket({},'Tài khoản'),'ACCOUNT');
 assert.ok(Object.values(workTemplates).every(template=>template.checks.some(check=>check.stage==='verification'&&check.required)));
});
