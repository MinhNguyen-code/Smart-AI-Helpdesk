import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {validateService,validateServiceRequest,validateServiceAnswers,validateApproval} from '../../src/validators/catalogValidator.js';
import {assertServiceApproval} from '../../src/policies/serviceApprovalPolicy.js';
import {allowedActions} from '../../src/policies/ticketWorkflowPolicy.js';
const service=()=>({name:'Cấp quyền ứng dụng',description:'IT xác minh quyền trước khi thực hiện.',conditions:'Không gửi OTP/mật khẩu.',category_id:1,owner_unit_id:null,is_active:true,approval_required:true,sla_priority:'P3',form_schema:[{key:'application',label:'Ứng dụng',type:'select',required:true,options:['LMS','Email']}],request_id:randomUUID()});
test('catalog validates bounded schemas and rejects duplicated/prototype keys and privileged extra fields',()=>{
 const input=service();assert.equal(validateService(input).form_schema[0].key,'application');
 for(const invalid of [{...input,form_schema:[...input.form_schema,...input.form_schema]},{...input,form_schema:[{...input.form_schema[0],key:'constructor'}]},{...input,role:'ADMIN'},{...input,form_schema:Array(9).fill(input.form_schema[0])}])assert.throws(()=>validateService(invalid),error=>error.statusCode===400);
});
test('request answers follow server schema, dates are real, and conditions need explicit consent',()=>{
 const input={request_id:randomUUID(),service_version:1,summary:'Cần hỗ trợ',conditions_accepted:true,answers:{application:'LMS'}};assert.equal(validateServiceRequest(input).answers.application,'LMS');assert.throws(()=>validateServiceRequest({...input,conditions_accepted:false}));
 const schema=validateService(service()).form_schema;assert.throws(()=>validateServiceAnswers(schema,{application:'Other'}));assert.throws(()=>validateServiceAnswers(schema,{application:'LMS',extra:'x'}));assert.throws(()=>validateServiceAnswers(schema,{}));assert.throws(()=>validateServiceAnswers([{key:'date',type:'date',required:true}],{date:'2026-02-30'}));
});
test('approval gate prevents fulfillment but permits clarification and requires deliberate decision',()=>{
 const ticket={status:'OPEN',reporter_id:1,assignee_id:2,approval_status:'PENDING'};for(const action of ['handle','assign','start','resolve','acknowledge'])assert.throws(()=>assertServiceApproval(ticket,action),error=>error.code==='SERVICE_APPROVAL_REQUIRED');for(const action of ['attach','reply','reply_public','reply_internal'])assert.doesNotThrow(()=>assertServiceApproval(ticket,action));
 assert.deepEqual(allowedActions({id:3,role:'ADMIN',is_active:true},ticket),['reply_public','attach']);assert.throws(()=>validateApproval({version:1,decision:'APPROVED',confirmed:false,note:'Đã xác minh'}));
});
