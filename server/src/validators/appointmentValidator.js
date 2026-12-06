import {fail} from '../errors/AppError.js';
import {redactSensitiveText} from '../utils/privacy.js';
import {requestId,serviceId} from './serviceStatusValidator.js';
import {businessToday} from '../../../shared/businessDate.js';
const bad=()=>fail(400,'Thông tin lịch hỗ trợ không hợp lệ.','INVALID_APPOINTMENT');
export {requestId as appointmentId};
export function appointmentNumber(value){if(typeof value==='boolean'||value===null||typeof value==='object'||(typeof value==='string'&&!/^[1-9]\d{0,9}$/.test(value)))bad();return serviceId(value);}
function shape(body,keys){if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!keys.includes(k)))bad();}
function text(value,max,min=0){if(typeof value!=='string'||value.length>max||value.trim().length<min)bad();return redactSensitiveText(value.trim());}
function version(value){if(!Number.isSafeInteger(value)||value<1||value>2147483647)bad();return value;}
export function appointmentTimestamp(value){
  if(typeof value!=='string')bad();const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/.exec(value);if(!m)bad();
  const[y,month,day,hour,minute,second]=m.slice(1,7).map(v=>Number(v||0)),check=new Date(Date.UTC(y,month-1,day));if(y<2000||y>2100||check.getUTCFullYear()!==y||check.getUTCMonth()!==month-1||check.getUTCDate()!==day||hour>23||minute>59||second>59)bad();
  if(m[8]!=='Z'){const[h,min]=m[8].slice(1).split(':').map(Number);if(h>14||min>59||(h===14&&min!==0))bad();}const date=new Date(value);if(!Number.isFinite(date.getTime()))bad();return date.toISOString();
}
export function appointmentSlot(body){shape(body,['staff_id','starts_at','ends_at','venue','confirmed','request_id']);if(body.confirmed!==true)bad();const starts_at=appointmentTimestamp(body.starts_at),ends_at=appointmentTimestamp(body.ends_at),duration=new Date(ends_at)-new Date(starts_at);if(duration<15*60000||duration>120*60000)bad();return{staff_id:appointmentNumber(body.staff_id),starts_at,ends_at,venue:text(body.venue,160,3),confirmed:true,request_id:requestId(body.request_id)};}
export function appointmentBooking(body){shape(body,['slot_id','ticket_id','subject','note','confirmed','request_id']);if(body.confirmed!==true)bad();return{slot_id:requestId(body.slot_id),ticket_id:body.ticket_id==null?null:appointmentNumber(body.ticket_id),subject:text(body.subject,160,5),note:text(body.note??'',1000),confirmed:true,request_id:requestId(body.request_id)};}
export function appointmentAction(body){shape(body,['action','slot_id','reason','confirmed','version','request_id']);if(!['RESCHEDULE','CANCEL','COMPLETE'].includes(body.action)||body.confirmed!==true)bad();if(body.action==='RESCHEDULE'?!body.slot_id:body.slot_id!==undefined)bad();return{action:body.action,...(body.slot_id?{slot_id:requestId(body.slot_id)}:{}),reason:text(body.reason,1000,5),confirmed:true,version:version(body.version),request_id:requestId(body.request_id)};}
export function slotCancellation(body){shape(body,['reason','confirmed','version','request_id']);if(body.confirmed!==true)bad();return{reason:text(body.reason,1000,5),confirmed:true,version:version(body.version),request_id:requestId(body.request_id)};}
export function appointmentCursor(query={}){shape(query,['before_id']);return query.before_id===undefined?undefined:appointmentNumber(query.before_id);}
export function appointmentRange(query={}){
  shape(query,['from','to','staff_id','status','page','manage']);
  const date=value=>{if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))bad();return appointmentTimestamp(value+'T00:00:00+07:00');};
  const start=date(query.from||businessToday()),end=query.to?new Date(new Date(date(query.to)).getTime()+86400000).toISOString():new Date(new Date(start).getTime()+14*86400000).toISOString();
  if(new Date(end)<=new Date(start)||new Date(end)-new Date(start)>31*86400000)bad();if(query.status&&!['BOOKED','CANCELLED','COMPLETED'].includes(query.status))bad();if(query.manage!==undefined&&!['true','false'].includes(query.manage))bad();const page=query.page===undefined?1:appointmentNumber(query.page);if(page>1000)bad();return{start,end,page,staff_id:query.staff_id?appointmentNumber(query.staff_id):null,status:query.status||null,manage:query.manage==='true'};
}
