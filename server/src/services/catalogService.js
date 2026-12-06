import {createHash} from 'node:crypto';
import {db} from '../db/index.js';
import {fail} from '../errors/AppError.js';
import {findActiveUserForShare} from '../repositories/userRepository.js';
import {insertAuditLog} from '../repositories/auditRepository.js';
import {createTicketForUser} from './ticketService.js';
import {createNotifications} from './notificationService.js';
import {calculateDeadlines} from '../policies/ticketPolicy.js';
import {validateServiceAnswers} from '../validators/catalogValidator.js';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const parse=value=>typeof value==='string'?JSON.parse(value):value;
const present=row=>row&&({...row,form_schema:parse(row.form_schema),is_active:Boolean(row.is_active),approval_required:Boolean(row.approval_required)});
async function actor(user,trx,admin=false){const current=await findActiveUserForShare(user.id,{},trx);if(!current)fail(401,'Tài khoản không hoạt động.');if(admin&&current.role!=='ADMIN')fail(403,'Chỉ Admin quản lý/phê duyệt dịch vụ.');return current;}
export async function catalogList(user,query,database=db){
 const page=Number(query.page||1),search=query.search||'',manage=query.manage==='true';if(Object.keys(query).some(key=>!['page','search','manage'].includes(key))||!Number.isSafeInteger(page)||page<1||page>100000||typeof search!=='string'||search.length>150||query.manage&&!['true','false'].includes(query.manage))fail(400,'Bộ lọc dịch vụ không hợp lệ.');if(manage&&user.role!=='ADMIN')fail(403,'Admin required');
 const rows=database('catalog_services as s').join('categories as c','c.id','s.category_id').leftJoin('support_units as u','u.id','s.owner_unit_id');if(!manage)rows.where('s.is_active',true).where('c.is_active',true).where(q=>q.whereNull('s.owner_unit_id').orWhere('u.is_active',true));if(search.trim())rows.where(q=>q.where('s.name','like','%'+search.trim().replace(/[%_]/g,'')+'%').orWhere('s.description','like','%'+search.trim().replace(/[%_]/g,'')+'%'));
 const count=await rows.clone().count('* as count').first();const items=await rows.select('s.id','s.name','s.description','s.conditions','s.category_id','c.name as category_name','s.owner_unit_id','u.name as owner_unit_name','s.approval_required','s.sla_priority','s.form_schema','s.is_active','s.version').orderBy('s.id','desc').limit(12).offset((page-1)*12);return{items:items.map(present),total:Number(count.count),page,pageSize:12};
}
export async function catalogOptions(user,database=db){if(user.role!=='ADMIN')fail(403,'Admin required');const[categories,units]=await Promise.all([database('categories').where('is_active',true).select('id','name'),database('support_units').where('is_active',true).select('id','name')]);return{categories,units};}
export async function saveService(user,id,input,database=db){
 const{request_id,version,...fields}=input,requestKey=request_id&&hash([user.id,request_id]),creationHash=hash(fields);
 async function save(){return database.transaction(async trx=>{
  const current=await actor(user,trx,true);const previous=id?await trx('catalog_services').where({id}).forUpdate().first():await trx('catalog_services').where('request_key',requestKey).first();
  if(id&&!previous)fail(404,'Không tìm thấy dịch vụ.');if(!id&&previous){if(previous.creation_hash!==creationHash)fail(409,'Mã gửi đã được dùng cho nội dung khác.');return{id:previous.id,replayed:true};}if(id&&previous.version!==version)fail(409,'Dịch vụ đã thay đổi. Tải lại trước khi lưu.','STALE_VERSION');
  if(!await trx('categories').where({id:fields.category_id,is_active:true}).forShare().first())fail(400,'Danh mục không hoạt động.');if(fields.owner_unit_id&&!await trx('support_units').where({id:fields.owner_unit_id,is_active:true}).forShare().first())fail(400,'Đội phụ trách không hoạt động.');if(fields.sla_priority&&!await trx('sla_policies').where({priority:fields.sla_priority,is_active:true}).forShare().first())fail(400,'SLA không hoạt động.');
  const row={...fields,form_schema:JSON.stringify(fields.form_schema),updated_by:current.id,updated_at:new Date(),version:id?version+1:1};let savedId=id;if(id)await trx('catalog_services').where({id}).update(row);else [savedId]=await trx('catalog_services').insert({...row,request_key:requestKey,creation_hash:creationHash});await insertAuditLog({actor_id:current.id,action:'CATALOG_SERVICE_SAVED',entity_type:'catalog_service',entity_id:String(savedId),safe_metadata:{version:row.version,is_active:row.is_active}},trx);return{id:savedId,version:row.version};
 });}try{return await save();}catch(error){if(!id&&error.code==='ER_DUP_ENTRY')return save();throw error;}
}
export async function createServiceRequest(user,serviceId,input,database=db){
 const requestHash=hash({serviceId,...input});
 return createTicketForUser(user,{title:'',description:'',impact:'individual',category_id:null,request_id:input.request_id},database,{id:serviceId,hash:requestHash,prepare:async(trx)=>{
  const service=present(await trx('catalog_services').where({id:serviceId,is_active:true}).forShare().first());if(!service)fail(404,'Dịch vụ chưa được mở nhận yêu cầu.');if(service.version!==input.service_version)fail(409,'Biểu mẫu dịch vụ đã thay đổi. Hãy tải lại và kiểm tra câu trả lời.','STALE_SERVICE');validateServiceAnswers(service.form_schema,input.answers);
  if(service.owner_unit_id&&!await trx('support_units').where({id:service.owner_unit_id,is_active:true}).forShare().first())fail(409,'Đội phụ trách tạm ngừng nhận yêu cầu.');
  return{...service,answers:input.answers,title:`${service.name}: ${input.summary}`.slice(0,255),description:input.summary,snapshot:{name:service.name,description:service.description,conditions:service.conditions,version:service.version,form_schema:service.form_schema,owner_unit_id:service.owner_unit_id,approval_required:service.approval_required,conditions_accepted:true}};
 }});
}
export async function decideServiceApproval(user,ticketId,input,database=db){return database.transaction(async trx=>{
 const ticket=await trx('tickets').where({id:ticketId}).forUpdate().first();if(!ticket||ticket.ticket_kind!=='SERVICE_REQUEST')fail(404,'Không tìm thấy yêu cầu dịch vụ.');const current=await actor(user,trx,true);if(ticket.reporter_id===current.id)fail(403,'Không tự phê duyệt yêu cầu của chính mình.');if(ticket.version!==input.version)fail(409,'Ticket đã thay đổi. Tải lại trước khi phê duyệt.','STALE_VERSION');if(ticket.approval_status!=='PENDING')fail(409,'Yêu cầu không còn chờ phê duyệt.');
 const snapshot=parse(ticket.service_snapshot),now=new Date(),deadlines=input.decision==='APPROVED'?calculateDeadlines(now,{...snapshot.sla,is_active:true}):{};const version=ticket.version+1;
 await trx('tickets').where({id:ticket.id}).update({...deadlines,approval_status:input.decision,approval_note:input.note,approved_by:current.id,approval_at:now,version,updated_at:now});await trx('ticket_history').insert({ticket_id:ticket.id,actor_id:current.id,event_type:'SERVICE_APPROVAL_DECIDED',old_value:'PENDING',new_value:input.decision,note:input.note});await insertAuditLog({actor_id:current.id,action:'SERVICE_APPROVAL_DECIDED',entity_type:'ticket',entity_id:String(ticket.id),safe_metadata:{decision:input.decision,version}},trx);
 await createNotifications(trx,[{recipient_id:ticket.reporter_id,ticket_id:ticket.id,notification_type:'STATUS_CHANGED',title:input.decision==='APPROVED'?'Yêu cầu dịch vụ đã được duyệt':'Yêu cầu dịch vụ chưa được duyệt',message:`Ticket ${ticket.ticket_code}; chưa xác nhận hoàn thành dịch vụ.`,deduplication_key:`service-approval:${ticket.id}:${version}`}]);return{saved:true,version};
 });}
