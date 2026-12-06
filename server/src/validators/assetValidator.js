import {businessToday} from '../../../shared/businessDate.js';
import {fail} from '../errors/AppError.js';
import {redactSensitiveText} from '../utils/privacy.js';
import {serviceId,requestId} from './serviceStatusValidator.js';
export {requestId as assetId};
const bad=()=>fail(400,'Dữ liệu thiết bị không hợp lệ.','INVALID_ASSET');
function shape(value,keys){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!keys.includes(key)))bad();}
function text(value,max,required=false){if(typeof value!=='string'||value.length>max||(required&&!value.trim()))bad();return redactSensitiveText(value.trim());}
function version(value){if(!Number.isSafeInteger(value)||value<0||value>2147483647)bad();return value;}
function date(value){if(value===null)return null;if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)bad();return value;}
export function assetContent(body){
  shape(body,['ownership','asset_code','name','type','support_unit_id','status','serial_number','specifications','purchased_on','warranty_until','is_archived','version','request_id']);
  if(!['PERSONAL','ORGANIZATION'].includes(body.ownership)||!['LAPTOP','DESKTOP','PRINTER','NETWORK','PERIPHERAL','OTHER'].includes(body.type)||!['IN_STOCK','IN_USE','MAINTENANCE','RETIRED','LOST'].includes(body.status)||typeof body.is_archived!=='boolean')bad();
  shape(body.specifications,['manufacturer','model','cpu','memory','storage','os','note']);
  const specifications=Object.fromEntries(Object.entries({manufacturer:80,model:120,cpu:120,memory:80,storage:120,os:120,note:1000}).map(([key,max])=>[key,text(body.specifications[key],max)]));
  const result={ownership:body.ownership,asset_code:text(body.asset_code,64,true),name:text(body.name,160,true),type:body.type,support_unit_id:body.support_unit_id===null?null:serviceId(body.support_unit_id),status:body.status,serial_number:text(body.serial_number,100),specifications,purchased_on:date(body.purchased_on),warranty_until:date(body.warranty_until),is_archived:body.is_archived,version:version(body.version),request_id:requestId(body.request_id)};
  if(!/^[A-Za-z0-9][A-Za-z0-9._ -]{0,63}$/.test(result.asset_code)||(result.purchased_on&&result.warranty_until&&result.warranty_until<result.purchased_on))bad();
  if(result.ownership==='PERSONAL'&&(result.support_unit_id||result.status==='IN_STOCK'))bad();
  return result;
}
export function allocationContent(body){
  shape(body,['action','assignee_id','condition','reason','version','request_id']);
  if(!['ASSIGN','RECLAIM'].includes(body.action)||!['IN_STOCK','MAINTENANCE','RETIRED','LOST'].includes(body.condition))bad();
  const result={action:body.action,assignee_id:body.assignee_id===null?null:serviceId(body.assignee_id),condition:body.condition,reason:text(body.reason,1000,true),version:version(body.version),request_id:requestId(body.request_id)};
  if(result.reason.length<5||(result.action==='ASSIGN'?(!result.assignee_id||result.condition!=='IN_STOCK'):result.assignee_id!==null))bad();return result;
}
export const maintenanceToday=businessToday;
export function maintenanceContent(body,now=new Date()){
  shape(body,['performed_on','outcome','visibility','summary','next_due_on','confirmed','version','request_id']);
  if(!['PASS','ISSUE','NOT_VERIFIED'].includes(body.outcome)||!['PUBLIC','INTERNAL'].includes(body.visibility)||body.confirmed!==true)bad();
  const performed_on=date(body.performed_on),next_due_on=date(body.next_due_on);
  if(!performed_on||performed_on>maintenanceToday(now)||(next_due_on&&next_due_on<performed_on))bad();
  return{performed_on,outcome:body.outcome,visibility:body.visibility,summary:text(body.summary,1500,true),next_due_on,confirmed:true,version:version(body.version),request_id:requestId(body.request_id)};
}
export function assetShare(body){
  shape(body,['asset_id','asset_version','include_specs','include_serial','confirmed','request_id']);
  if(typeof body.include_specs!=='boolean'||typeof body.include_serial!=='boolean'||body.confirmed!==true)fail(400,'Chọn thông tin và xác nhận chia sẻ thiết bị vào hồ sơ.');
  return{asset_id:requestId(body.asset_id),asset_version:version(body.asset_version),include_specs:body.include_specs,include_serial:body.include_serial,confirmed:true,request_id:requestId(body.request_id)};
}
export function assetQuery(query){
  shape(query,['q','page','ownership','archived']);const page=query.page===undefined?1:serviceId(query.page);
  if(page>1000||(query.q!==undefined&&(typeof query.q!=='string'||query.q.length>120))||(query.ownership&&!['PERSONAL','ORGANIZATION'].includes(query.ownership))||(query.archived!==undefined&&!['true','false'].includes(query.archived)))bad();
  return{page,q:String(query.q||'').trim(),ownership:query.ownership||null,archived:query.archived==='true'};
}
