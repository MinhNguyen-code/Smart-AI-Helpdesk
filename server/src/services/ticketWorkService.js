import {db} from '../db/index.js';
import {fail} from '../errors/AppError.js';
import {findActiveUserForShare} from '../repositories/userRepository.js';
import {findAuthorizedTicketById,findTicketByIdForUpdate} from '../repositories/ticketRepository.js';
import {workTemplates,templateForTicket,workReadiness,parseChecks,assertWorkReady} from '../policies/ticketWorkPolicy.js';
import {insertAuditLog} from '../repositories/auditRepository.js';
import {assertTicketRunbooksReady,resetRunbookVerification} from './runbookService.js';
import {requireTicketAction,ticketRoutingPermissions} from './routingService.js';

const internalAccess=(user,ticket)=>user.role==='ADMIN'||(user.role==='IT_AGENT'&&user.id===ticket.assignee_id&&user.id!==ticket.reporter_id);
async function activeActor(user,client){const actor=await findActiveUserForShare(user.id,{},client);if(!actor)fail(401,'Tài khoản không hoạt động.');return actor;}
async function assertEditor(user,ticket,input,client){
 if(!internalAccess(user,ticket))fail(403,'Chỉ kỹ thuật viên đang phụ trách hoặc quản trị viên được cập nhật hồ sơ xử lý.','WORK_ACCESS_DENIED');
 await requireTicketAction(client,user,ticket,'handle');
 if(ticket.status!=='IN_PROGRESS')fail(409,'Bắt đầu hoặc tiếp tục xử lý ticket trước khi cập nhật hồ sơ.','WORK_TICKET_NOT_ACTIVE');
 if(user.role==='ADMIN'&&user.id!==ticket.assignee_id&&String(input.override_reason||'').trim().length<5)fail(400,'Quản trị viên cần ghi lý do can thiệp.','WORK_OVERRIDE_REASON_REQUIRED');
}
const recordFields=['location','asset_label','diagnosis','root_cause','actions_taken','verification','public_summary','follow_up'];
export async function getTicketWork(user,ticketId,{before_id}={},client=db){
 return client.transaction(async trx=>{
  const actor=await activeActor(user,trx),ticket=await findAuthorizedTicketById(ticketId,actor,trx);
  if(!ticket)fail(404,'Ticket not found');
  const record=await trx('ticket_work_records').where('ticket_id',ticket.id).first();
  const checks=record?parseChecks(record.checks):[];
  const completed=checks.filter(row=>['DONE','NOT_APPLICABLE'].includes(row.result)).length;
  const permissions=await ticketRoutingPermissions(trx,actor,ticket);
  if(!internalAccess(actor,ticket)||(permissions&&!permissions.can_read_internal))return{required:Boolean(ticket.work_plan_required),progress:{completed,total:checks.length},published_summary:record?.published_summary||null,published_at:record?.published_at||null};
  const category=ticket.category_id?await trx('categories').where('id',ticket.category_id).first('name'):null;
  const query=trx('ticket_work_entries as entry').leftJoin('users as author','author.id','entry.author_id').where('entry.ticket_id',ticket.id)
   .select('entry.id','entry.entry_type','entry.body','entry.created_at','author.full_name as author_name').orderBy('entry.id','desc').limit(21);
  if(before_id!==undefined){if(!/^\d+$/.test(String(before_id))||Number(before_id)<1)fail(400,'Invalid entry cursor');query.where('entry.id','<',Number(before_id));}
  const entries=await query;
  return{required:Boolean(ticket.work_plan_required),ticket_version:ticket.version,can_edit:ticket.status==='IN_PROGRESS',admin_override:actor.role==='ADMIN'&&actor.id!==ticket.assignee_id,
   template_key:record?.template_key||templateForTicket(ticket,category?.name),templates:workTemplates,record:record?{...record,checks}:null,
   readiness:workReadiness(record),entries:entries.slice(0,20),has_more:entries.length>20};
 });
}
export async function saveTicketWork(user,ticketId,input,client=db){
 return client.transaction(async trx=>{
  const ticket=await findTicketByIdForUpdate(ticketId,trx);if(!ticket)fail(404,'Ticket not found');
  const actor=await activeActor(user,trx);await assertEditor(actor,ticket,input,trx);
  if(ticket.version!==input.ticket_version)fail(409,'Ticket đã thay đổi. Tải lại hồ sơ trước khi lưu.','STALE_VERSION');
  const previous=await trx('ticket_work_records').where('ticket_id',ticket.id).first();
  if((previous?.version||0)!==input.version)fail(409,'Hồ sơ đã thay đổi. Bản nháp của bạn được giữ để đối chiếu.','STALE_WORK_VERSION');
  if(previous&&previous.template_key!==input.template_key)fail(409,'Giữ quy trình đã chọn để bảo toàn checklist và lịch sử.','WORK_TEMPLATE_LOCKED');
  const fields=Object.fromEntries(recordFields.map(key=>[key,input[key]]));
  const now=new Date(),version=input.version+1;
  const row={...fields,template_key:input.template_key,checks:JSON.stringify(input.checks),updated_by:actor.id,version,updated_at:now};
  if(previous)await trx('ticket_work_records').where('ticket_id',ticket.id).update(row);else await trx('ticket_work_records').insert({...row,ticket_id:ticket.id});
  await trx('tickets').where('id',ticket.id).update({version:ticket.version+1,updated_at:now});
  const completed=input.checks.filter(check=>['DONE','NOT_APPLICABLE'].includes(check.result)).length;
  await trx('ticket_work_entries').insert({ticket_id:ticket.id,author_id:actor.id,entry_type:'RECORD_UPDATED',body:`Đã lưu hồ sơ xử lý lần ${version}; checklist ${completed}/${input.checks.length}.`});
  await auditWork(trx,actor,ticket,'WORK_RECORD_UPDATED',{work_version:version,ticket_version:ticket.version+1,completed,total:input.checks.length,override_reason:input.override_reason||undefined});
  return{saved:true,version,ticket_version:ticket.version+1,readiness:workReadiness({...row,checks:input.checks})};
 });
}
async function auditWork(trx,actor,ticket,action,metadata){
 await trx('ticket_history').insert({ticket_id:ticket.id,actor_id:actor.id,event_type:action,new_value:String(metadata.work_version||metadata.entry_id||'')});
 await insertAuditLog({actor_id:actor.id,action,entity_type:'ticket',entity_id:String(ticket.id),safe_metadata:metadata},trx);
}
export async function addWorkEntry(user,ticketId,input,client=db){
 return client.transaction(async trx=>{
  const ticket=await findTicketByIdForUpdate(ticketId,trx);if(!ticket)fail(404,'Ticket not found');
  const actor=await activeActor(user,trx);await assertEditor(actor,ticket,input,trx);
  const replay=await trx('ticket_work_entries').where({ticket_id:ticket.id,author_id:actor.id,client_message_id:input.client_message_id}).first();
  if(replay){if(replay.body!==input.body||replay.entry_type!==input.entry_type)fail(409,'Mã gửi đã được dùng cho nội dung khác.','WORK_ENTRY_ID_REUSED');return{id:replay.id,replayed:true,ticket_version:ticket.version};}
  if(ticket.version!==input.ticket_version)fail(409,'Ticket đã thay đổi. Tải lại trước khi ghi nhật ký.','STALE_VERSION');
  const [id]=await trx('ticket_work_entries').insert({ticket_id:ticket.id,author_id:actor.id,entry_type:input.entry_type,body:input.body,client_message_id:input.client_message_id});
  await trx('tickets').where('id',ticket.id).update({version:ticket.version+1,updated_at:new Date()});
  await auditWork(trx,actor,ticket,'WORK_ENTRY_ADDED',{entry_id:id,entry_type:input.entry_type,override_reason:input.override_reason||undefined});
  return{id,ticket_version:ticket.version+1};
 });
}
// Called under the same parent-ticket lock as the lifecycle mutation.
export async function applyWorkLifecycle(trx,ticket,status,message,now,actor){
 if(status==='RESOLVED')await assertTicketRunbooksReady(trx,ticket);
 if(ticket.status==='RESOLVED'&&status==='IN_PROGRESS')await resetRunbookVerification(trx,ticket,actor,now);
 const record=await trx('ticket_work_records').where('ticket_id',ticket.id).first();
 if(status==='RESOLVED'&&(ticket.work_plan_required||record)){
  assertWorkReady(record);
  if(String(message||'').trim().length<10)fail(400,'Nhập nội dung bàn giao công khai để người dùng kiểm tra kết quả.','WORK_HANDOVER_REQUIRED');
  await trx('ticket_work_records').where('ticket_id',ticket.id).update({published_summary:message.trim(),published_at:now});
 }
 if(ticket.status==='RESOLVED'&&status==='IN_PROGRESS'&&record){
  const verificationKeys=new Set(workTemplates[record.template_key].checks.filter(check=>check.stage==='verification').map(check=>check.key));
  const checks=parseChecks(record.checks).map(check=>verificationKeys.has(check.key)?{...check,result:'TODO',note:''}:check);
  await trx('ticket_work_records').where('ticket_id',ticket.id).update({checks:JSON.stringify(checks),verification:'',version:record.version+1,updated_at:now});
 }
}
