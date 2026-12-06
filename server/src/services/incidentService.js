import {createHash} from 'node:crypto';
import {db} from '../db/index.js';
import {fail} from '../errors/AppError.js';
import {displayName,redactSensitiveText} from '../utils/privacy.js';
import {findActiveUserForShare} from '../repositories/userRepository.js';
import {insertAuditLog} from '../repositories/auditRepository.js';
import {visibleIncidentRecords,internalIncidentTickets} from '../repositories/incidentRepository.js';
import {requireTicketAction} from './routingService.js';
import {createNotifications} from './notificationService.js';
import {incidentQuery,candidateQuery} from '../validators/incidentValidator.js';

const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const missing=()=>fail(404,'Không tìm thấy hồ sơ điều tra được phép xem.','INCIDENT_NOT_FOUND');
const stale=()=>fail(409,'Hồ sơ điều tra đã thay đổi. Giữ bản nháp, tải lại để đối chiếu.','INCIDENT_VERSION_CONFLICT');
const parse=value=>typeof value==='string'?JSON.parse(value):value;
const present=row=>({...row,prevention:parse(row.prevention),owner_name:row.owner_name?displayName(row.owner_name,'Nhân viên IT'):undefined});
async function actor(user,database,lock=false) {
  const current=lock?await findActiveUserForShare(user.id,{},database):await database('users').where({id:user.id,is_active:true}).first();
  if (!current) fail(401,'Tài khoản không hoạt động.');
  if (!['ADMIN','IT_AGENT'].includes(current.role)) fail(403,'Hồ sơ điều tra dành cho bộ phận IT.');
  return current;
}
async function allowedRecord(current,id,database,lock=false) {
  const record=await visibleIncidentRecords(current,database).where('r.id',id).first('r.id','r.owner_unit_id');
  if(!record)missing();
  if(lock)await unitAllowed(current,record.owner_unit_id,database);
}
async function unitAllowed(current,id,trx) {
  if (!id) return;
  if (!await trx('support_units').where({id,is_active:true}).forShare().first('id')) fail(400,'Đội phụ trách không hoạt động.');
  if (current.role!=='ADMIN'&&!await trx('support_unit_memberships').where({unit_id:id,user_id:current.id}).forShare().first('unit_id')) fail(403,'Bạn không thuộc đội phụ trách này.');
}
async function references(current,input,trx,id=null) {
  await unitAllowed(current,input.owner_unit_id,trx);
  if (input.category_id&&!await trx('categories').where({id:input.category_id,is_active:true}).first('id')) fail(400,'Danh mục không hoạt động.');
  if (input.it_service_id&&!await trx('it_services').where({id:input.it_service_id,is_active:true}).first('id')) fail(400,'Dịch vụ không hoạt động.');
  if (input.incident_id) {
    if (input.incident_id===id) fail(400,'Problem không được tham chiếu chính nó.');
    const parent=await visibleIncidentRecords(current,trx).where({'r.id':input.incident_id,'r.kind':'MAJOR_INCIDENT'}).first('r.id');
    if (!parent) fail(404,'Không tìm thấy sự cố diện rộng được phép liên kết.');
  }
}
async function replay(trx,record,input,payload) {
  const event=await trx('incident_events').where({record_id:record.id,request_id:input.request_id}).first();
  if (!event) return null;
  if (event.payload_hash!==payload) stale();
  const publicResult=event.action==='PUBLIC_UPDATE'?parse(event.snapshot):null;
  return {id:record.id,version:event.version,replayed:true,...(publicResult?{recipients:publicResult.recipients}: {})};
}
async function event(trx,current,record,action,input,payload,snapshot) {
  const version=record.version+1;
  await trx('incident_records').where({id:record.id}).update({version,updated_at:new Date()});
  await trx('incident_events').insert({record_id:record.id,request_id:input.request_id,payload_hash:payload,actor_id:current.id,action,version,snapshot:JSON.stringify(snapshot)});
  await insertAuditLog({actor_id:current.id,action:'INCIDENT_'+action,entity_type:'incident',entity_id:record.id,safe_metadata:{version}},trx);
  return {id:record.id,version};
}
export async function listIncidents(user,query,database=db) {
  const current=await actor(user,database),options=incidentQuery(query),base=visibleIncidentRecords(current,database);
  if (options.kind) base.where('r.kind',options.kind);
  if (options.status) base.where('r.status',options.status);
  if (options.q) base.where(q=>q.where('r.title','like','%'+options.q+'%').orWhere('r.location','like','%'+options.q+'%'));
  const [{total}]=await base.clone().count('* as total');
  const items=await base.leftJoin('users as owner','owner.id','r.owner_id').leftJoin('it_services as service','service.id','r.it_service_id')
    .select('r.id','r.kind','r.title','r.location','r.status','r.root_cause_state','r.version','r.updated_at','owner.full_name as owner_name','service.name as service_name')
    .orderBy('r.updated_at','desc').orderBy('r.id').limit(20).offset((options.page-1)*20);
  return {items:items.map(row=>({...row,owner_name:displayName(row.owner_name,'Nhân viên IT')})),total:Number(total),page:options.page,pageSize:20};
}
export async function readIncident(user,id,database=db) {
  const current=await actor(user,database);
  const record=await visibleIncidentRecords(current,database).where('r.id',id).leftJoin('users as owner','owner.id','r.owner_id')
    .leftJoin('support_units as unit','unit.id','r.owner_unit_id').leftJoin('it_services as service','service.id','r.it_service_id')
    .select('r.*','owner.full_name as owner_name','unit.name as unit_name','service.name as service_name').first();
  if (!record) missing();
  const links=await internalIncidentTickets(current,database).join('incident_ticket_links as link','link.ticket_id','tickets.id')
    .where({'link.record_id':id,'link.is_active':true}).select('tickets.id','tickets.ticket_code','tickets.title','tickets.status','tickets.version','tickets.created_at').orderBy('tickets.id').limit(50);
  return {...present(record),links,source:'Hồ sơ do IT quản lý; liên kết không khẳng định các ticket có chung nguyên nhân.'};
}
export async function incidentHistory(user,id,beforeId,database=db) {
  const current=await actor(user,database);await allowedRecord(current,id,database);
  const query=database('incident_events').where({record_id:id}).select('id','action','version','snapshot','created_at').orderBy('id','desc').limit(11);
  if (beforeId) query.where('id','<',beforeId);
  const rows=await query,projected=rows.slice(0,10).map(row=>({...row,snapshot:parse(row.snapshot)}));
  const sourceIds=projected.map(row=>row.snapshot.ticket_id).filter(Number.isSafeInteger);
  const allowed=new Set(sourceIds.length?await internalIncidentTickets(current,database).whereIn('tickets.id',sourceIds).pluck('tickets.id'):[]);
  return {items:projected.map(row=>{
    if(row.snapshot.ticket_id&&!allowed.has(row.snapshot.ticket_id))return {...row,snapshot:{source_restricted:true}};
    return row;
  }),has_more:rows.length>10};
}
export async function saveIncident(user,id,input,database=db) {
  return database.transaction(async trx=>{
    const old=id?await trx('incident_records').where({id}).forUpdate().first():null;
    if (id&&!old) missing();
    const current=await actor(user,trx,true),payload=digest({action:id?'UPDATED':'CREATED',input});
    if (old) {
      await allowedRecord(current,id,trx,true);
      const previous=await replay(trx,old,input,payload);if (previous) return previous;
      if (old.version!==input.version) stale();
      if (old.kind!==input.kind) fail(409,'Giữ nguyên loại hồ sơ để bảo toàn lịch sử Incident/Problem.');
      if (old.owner_unit_id!==input.owner_unit_id&&current.role!=='ADMIN'&&old.owner_id!==current.id) fail(403,'Chỉ người phụ trách hoặc quản trị viên được đổi đội điều tra.');
    } else if (input.version!==0) stale();
    await references(current,input,trx,id);
    const {version,request_id,...content}=input;
    if (old) {
      await trx('incident_records').where({id}).update({...content,prevention:JSON.stringify(content.prevention)});
      return event(trx,current,old,'UPDATED',input,payload,content);
    }
    id=request_id;
    // Unique UUID creation avoids actor-exclusive → existing-ticket lock cycles.
    await trx('incident_records').insert({...content,id,owner_id:current.id,created_by:current.id,creation_hash:payload,prevention:JSON.stringify(content.prevention),version:1}).onConflict('id').ignore();
    const created=await trx('incident_records').where({id}).forUpdate().first();
    if (created.created_by!==current.id||created.creation_hash!==payload) stale();
    if (await trx('incident_events').where({record_id:id,request_id}).forShare().first()) return {id,version:1,replayed:true};
    await trx('incident_events').insert({record_id:id,request_id,payload_hash:payload,actor_id:current.id,action:'CREATED',version:1,snapshot:JSON.stringify(content)});
    await insertAuditLog({actor_id:current.id,action:'INCIDENT_CREATED',entity_type:'incident',entity_id:id,safe_metadata:{kind:input.kind}},trx);
    return {id,version:1};
  });
}
export async function linkIncidentTicket(user,id,input,database=db) {
  return database.transaction(async trx=>{
    const record=await trx('incident_records').where({id}).forUpdate().first();if (!record) missing();
    const ticket=await trx('tickets').where({id:input.ticket_id}).forUpdate().first();
    const current=await actor(user,trx,true);await allowedRecord(current,id,trx,true);
    if (!ticket||(ticket.ticket_kind&&ticket.ticket_kind!=='INCIDENT')) fail(404,'Không tìm thấy ticket sự cố được phép liên kết.');
    await requireTicketAction(trx,current,ticket,'handle');
    const payload=digest({action:'LINK',input}),previous=await replay(trx,record,input,payload);if (previous) return previous;
    if (input.version!==record.version) stale();
    if (input.linked) {
      const [{total}]=await trx('incident_ticket_links').where({record_id:id,is_active:true}).count('* as total');
      const existing=await trx('incident_ticket_links').where({record_id:id,ticket_id:ticket.id}).first();
      if (Number(total)>=50&&!existing?.is_active) fail(409,'Một hồ sơ hỗ trợ tối đa 50 ticket liên quan.');
    }
    const fields={record_id:id,ticket_id:ticket.id,is_active:input.linked,linked_by:current.id,updated_at:new Date()};
    await trx('incident_ticket_links').insert(fields).onConflict(['record_id','ticket_id']).merge(fields);
    return event(trx,current,record,input.linked?'LINKED':'UNLINKED',input,payload,{ticket_id:ticket.id,linked:input.linked});
  });
}
export async function publishIncidentUpdate(user,id,input,database=db) {
  return database.transaction(async trx=>{
    const record=await trx('incident_records').where({id}).forUpdate().first();if (!record) missing();
    const ids=await trx('incident_ticket_links').where({record_id:id,is_active:true}).orderBy('ticket_id').limit(51).pluck('ticket_id');
    if (!ids.length||ids.length>50) fail(409,'Cần từ 1 đến 50 ticket đã liên kết trước khi gửi cập nhật.');
    const tickets=await trx('tickets').whereIn('id',ids).orderBy('id').forUpdate();
    const current=await actor(user,trx,true);await allowedRecord(current,id,trx,true);
    for (const ticket of tickets) await requireTicketAction(trx,current,ticket,'reply','public');
    const payload=digest({action:'PUBLIC_UPDATE',input}),previous=await replay(trx,record,input,payload);if (previous) return previous;
    if (input.version!==record.version) stale();
    const recipients=[...new Map(tickets.map(ticket=>[ticket.reporter_id,ticket])).values()];
    const notices=recipients.map(ticket=>({recipient_id:ticket.reporter_id,ticket_id:ticket.id,notification_type:'INCIDENT_UPDATE',title:'Cập nhật từ bộ phận IT',message:input.message,deduplication_key:`incident:${id}:${input.request_id}:${ticket.id}:${ticket.reporter_id}`}));
    await createNotifications(trx,notices);
    // A public update is not an ACK, a comment or a lifecycle change: never alters SLA.
    const result=await event(trx,current,record,'PUBLIC_UPDATE',input,payload,{message:input.message,recipients:recipients.length,affected_tickets:tickets.length});
    return {...result,recipients:recipients.length};
  });
}
export async function incidentCandidates(user,id,query,database=db) {
  const current=await actor(user,database);const record=await visibleIncidentRecords(current,database).where('r.id',id).first('r.*');if (!record) missing();
  const {q,days}=candidateQuery(query),words=(q||record.title).toLocaleLowerCase().match(/[\p{L}\p{N}]{2,}/gu)?.slice(0,4)||[];
  const knownService=record.it_service_id?database('incident_ticket_links as source_link').join('incident_records as source_record','source_record.id','source_link.record_id')
    .where({'source_link.is_active':true,'source_record.it_service_id':record.it_service_id})
    .whereIn('source_record.id',visibleIncidentRecords(current,database).select('r.id')).select('source_link.ticket_id'):null;
  const base=internalIncidentTickets(current,database).leftJoin('ticket_work_records as work',function(){
    this.on('work.ticket_id','=','tickets.id');
    // Work/location has a narrower source boundary than same-team ticket metadata.
    if(current.role!=='ADMIN')this.andOn('tickets.assignee_id','=',database.raw('?', [current.id]));
  })
    .where(kind=>kind.whereNull('tickets.ticket_kind').orWhere('tickets.ticket_kind','INCIDENT'))
    .where('tickets.created_at','>=',new Date(Date.now()-days*86400000)).where('tickets.created_at','<=',new Date());
  base.where(match=>{
    for (const word of words) match.orWhere('tickets.title','like','%'+word+'%');
    if (record.category_id) match.orWhere('tickets.category_id',record.category_id);
    if (record.location) match.orWhere('work.location',record.location);
    if (knownService) match.orWhereIn('tickets.id',knownService.clone());
    if (!words.length&&!record.category_id&&!record.location&&!knownService) match.whereRaw('1=0');
  });
  const rows=await base.select('tickets.id','tickets.ticket_code','tickets.title','tickets.category_id','tickets.status','tickets.assignee_id','tickets.created_at','tickets.approval_status','work.location')
    .orderBy('tickets.created_at','desc').orderBy('tickets.id','desc').limit(101);
  const serviceIds=knownService?new Set((await knownService.clone().whereIn('source_link.ticket_id',rows.slice(0,100).map(row=>row.id)).limit(5000)).map(item=>item.ticket_id)):new Set();
  const linked=new Set(await database('incident_ticket_links').where({record_id:id,is_active:true}).pluck('ticket_id'));
  return {items:rows.slice(0,100).map(ticket=>{
    const reasons=[`Trong ${days} ngày gần đây`];
    if (words.some(word=>ticket.title.toLocaleLowerCase().includes(word))) reasons.push('Từ khóa trong tiêu đề');
    if (record.category_id===ticket.category_id&&record.category_id) reasons.push('Cùng danh mục');
    if (record.location&&record.location===ticket.location) reasons.push('Cùng khu vực đã ghi trong hồ sơ xử lý');
    if (serviceIds.has(ticket.id)) reasons.push('Dịch vụ đã được liên kết thủ công');
    return {id:ticket.id,ticket_code:ticket.ticket_code,title:redactSensitiveText(ticket.title),status:ticket.status,created_at:ticket.created_at,reasons,linked:linked.has(ticket.id),can_link:ticket.status!=='CLOSED'&&!['PENDING','REJECTED'].includes(ticket.approval_status)&&(current.role==='ADMIN'||ticket.assignee_id===current.id)};
  }).slice(0,20),bounded:rows.length>20,criteria:{days,keywords:words,category_id:record.category_id,location:record.location,service_id:record.it_service_id},notice:'Ứng viên từ rule/search trong phạm vi quyền; cần đối chiếu trước khi liên kết, không suy chung nguyên nhân.'};
}
export async function incidentsForTicket(user,ticketId,database=db) {
  const current=await actor(user,database);
  if (!await internalIncidentTickets(current,database).where('tickets.id',ticketId).first('tickets.id')) return {items:[]};
  const items=await visibleIncidentRecords(current,database).join('incident_ticket_links as link','link.record_id','r.id')
    .where({'link.ticket_id':ticketId,'link.is_active':true}).select('r.id','r.kind','r.title','r.status','r.updated_at').orderBy('r.updated_at','desc').limit(10);
  return {items};
}
