import {fail} from '../errors/AppError.js';
import {redactSensitiveText} from '../utils/privacy.js';
import {serviceId,requestId} from './serviceStatusValidator.js';

export {requestId as recordId};
const bad = () => fail(400,'Dữ liệu điều tra không hợp lệ.','INVALID_INCIDENT');
function shape(value,keys) {
  if (!value || typeof value!=='object' || Array.isArray(value) || Object.keys(value).some(key=>!keys.includes(key))) bad();
}
function text(value,max,required=false) {
  if (typeof value!=='string' || value.length>max || (required&&!value.trim())) bad();
  return redactSensitiveText(value.trim());
}
function version(value) {
  if (!Number.isSafeInteger(value)||value<0||value>2147483647) bad();
  return value;
}
function nullableId(value) { return value===null ? null : serviceId(value); }
function date(value) {
  if (value===null) return null;
  if (typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value) bad();
  return value;
}
export function incidentContent(body) {
  shape(body,['kind','title','summary','location','category_id','it_service_id','owner_unit_id','incident_id','status','root_cause_state','root_cause','workaround','permanent_solution','prevention','version','request_id']);
  if (!['MAJOR_INCIDENT','PROBLEM'].includes(body.kind)||!['OPEN','INVESTIGATING','MITIGATED','RESOLVED','CLOSED'].includes(body.status)||!['UNKNOWN','HYPOTHESIS','CONFIRMED'].includes(body.root_cause_state)||!Array.isArray(body.prevention)||body.prevention.length>12) bad();
  const prevention=body.prevention.map(item=>{
    shape(item,['id','action','owner','due_date','status','evidence']);
    if (!['OPEN','DONE','CANCELLED'].includes(item.status)) bad();
    const result={id:requestId(item.id),action:text(item.action,300,true),owner:text(item.owner,120,true),due_date:date(item.due_date),status:item.status,evidence:text(item.evidence,1000)};
    if (result.status!=='OPEN'&&result.evidence.length<5) bad();
    return result;
  });
  if (new Set(prevention.map(item=>item.id)).size!==prevention.length) bad();
  const result={kind:body.kind,title:text(body.title,180,true),summary:text(body.summary,3000,true),location:text(body.location,160),category_id:nullableId(body.category_id),it_service_id:nullableId(body.it_service_id),owner_unit_id:nullableId(body.owner_unit_id),incident_id:body.incident_id===null?null:requestId(body.incident_id),status:body.status,root_cause_state:body.root_cause_state,root_cause:text(body.root_cause,2000),workaround:text(body.workaround,2000),permanent_solution:text(body.permanent_solution,2000),prevention,version:version(body.version),request_id:requestId(body.request_id)};
  if (result.kind==='MAJOR_INCIDENT'&&result.incident_id) bad();
  if (result.root_cause_state!=='UNKNOWN'&&result.root_cause.length<5) bad();
  if (['MITIGATED','RESOLVED','CLOSED'].includes(result.status)&&result.workaround.length<5&&result.permanent_solution.length<5) fail(400,'Ghi biện pháp khôi phục hoặc giải pháp đã kiểm chứng trước khi kết thúc điều tra.');
  if (result.kind==='PROBLEM'&&['RESOLVED','CLOSED'].includes(result.status)&&(result.root_cause_state!=='CONFIRMED'||result.permanent_solution.length<10||!prevention.length||prevention.some(item=>item.status==='OPEN'))) fail(400,'Problem cần nguyên nhân đã xác minh, giải pháp lâu dài và kết quả các biện pháp phòng ngừa.');
  return result;
}
export function incidentLink(body) {
  shape(body,['ticket_id','linked','version','request_id']);
  if (typeof body.linked!=='boolean') bad();
  return {ticket_id:serviceId(body.ticket_id),linked:body.linked,version:version(body.version),request_id:requestId(body.request_id)};
}
export function publicIncidentUpdate(body) {
  shape(body,['message','confirmed','version','request_id']);
  if (body.confirmed!==true) fail(400,'Xác nhận nội dung công khai trước khi gửi đến người bị ảnh hưởng.');
  return {message:text(body.message,1500,true),confirmed:true,version:version(body.version),request_id:requestId(body.request_id)};
}
export function incidentQuery(query) {
  shape(query,['q','page','kind','status']);
  const page=query.page===undefined?1:serviceId(query.page);
  if (page>1000||(query.q!==undefined&&(typeof query.q!=='string'||query.q.length>120))||(query.kind&&!['MAJOR_INCIDENT','PROBLEM'].includes(query.kind))||(query.status&&!['OPEN','INVESTIGATING','MITIGATED','RESOLVED','CLOSED'].includes(query.status))) bad();
  return {page,q:String(query.q||'').trim(),kind:query.kind||null,status:query.status||null};
}
export function candidateQuery(query) {
  shape(query,['q','days']);
  const days=query.days===undefined?7:serviceId(query.days);
  if (days>31||(query.q!==undefined&&(typeof query.q!=='string'||query.q.length>120))) bad();
  return {q:String(query.q||'').trim(),days};
}
