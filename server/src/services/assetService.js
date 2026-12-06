import {createHash} from 'node:crypto';
import {db} from '../db/index.js';
import {fail} from '../errors/AppError.js';
import {displayName} from '../utils/privacy.js';
import {visibleAssets} from '../repositories/assetRepository.js';
import {findActiveUserForShare} from '../repositories/userRepository.js';
import {findAuthorizedTicketById,buildAuthorizedTicketQuery} from '../repositories/ticketRepository.js';
import {insertAuditLog} from '../repositories/auditRepository.js';
import {requireTicketAction,ticketRoutingPermissions} from './routingService.js';
import {assetQuery} from '../validators/assetValidator.js';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const parse=value=>typeof value==='string'?JSON.parse(value):value;
const day=value=>value instanceof Date?value.toISOString().slice(0,10):value;
const missing=()=>fail(404,'Không tìm thấy thiết bị trong phạm vi quyền.','ASSET_NOT_FOUND');
const stale=()=>fail(409,'Thiết bị đã thay đổi. Giữ bản nháp và tải lại để đối chiếu.','ASSET_VERSION_CONFLICT');
async function actor(user,database,lock=false){const current=lock?await findActiveUserForShare(user.id,{},database):await database('users').where({id:user.id,is_active:true}).first();if(!current)fail(401,'Tài khoản không hoạt động.');return current;}
async function membership(user,unit,database,lock=false){
  if(user.role!=='IT_AGENT'||!unit)return false;
  let query=database('support_unit_memberships as m').join('support_units as u','u.id','m.unit_id').where({'m.user_id':user.id,'m.unit_id':unit,'u.is_active':true}).select('m.unit_id');
  if(lock)query=query.forShare();return Boolean(await query.first());
}
async function permissions(user,asset,database,lock=false){
  const personal=asset.ownership==='PERSONAL'&&asset.personal_owner_id===user.id,org=asset.ownership==='ORGANIZATION',admin=org&&user.role==='ADMIN',member=org&&await membership(user,asset.support_unit_id,database,lock);
  return{can_read:personal||admin||member||(org&&asset.assignee_id===user.id),can_edit:personal||admin,can_maintain:personal||admin||member,can_internal:personal||admin||member,can_allocate:admin};
}
async function unitExists(id,database){if(id&&!await database('support_units').where({id,is_active:true}).forShare().first('id'))fail(400,'Đội quản lý thiết bị không hoạt động.');}
const codeScope=(user,input)=>`${input.ownership==='PERSONAL'?'P:'+user.id:'O'}:${input.asset_code.toUpperCase()}`;
function projection(row,rights){
  const {creation_hash,code_scope,...fields}=row;
  return{...fields,specifications:parse(row.specifications),purchased_on:day(row.purchased_on),warranty_until:day(row.warranty_until),is_archived:Boolean(row.is_archived),assignee_name:row.assignee_name?displayName(row.assignee_name,'Người sử dụng'):null,permissions:rights};
}
async function eventReplay(trx,asset,input,payload){const old=await trx('asset_events').where({asset_id:asset.id,request_id:input.request_id}).forShare().first();if(!old)return null;if(old.payload_hash!==payload)stale();return{id:asset.id,version:old.version,replayed:true};}
async function appendEvent(trx,current,asset,action,input,payload,snapshot){
  const version=asset.version+1;await trx('assets').where({id:asset.id}).update({version,updated_at:new Date()});
  await trx('asset_events').insert({asset_id:asset.id,actor_id:current.id,action,request_id:input.request_id,payload_hash:payload,version,snapshot:JSON.stringify(snapshot)});
  await insertAuditLog({actor_id:current.id,action:'ASSET_'+action,entity_type:'asset',entity_id:asset.id,safe_metadata:{version}},trx);return{id:asset.id,version};
}
export async function listAssets(user,query,database=db){
  const current=await actor(user,database),options=assetQuery(query),base=visibleAssets(current,database).where('a.is_archived',options.archived);
  if(options.ownership)base.where('a.ownership',options.ownership);
  if(options.q)base.where(search=>search.where('a.name','like','%'+options.q+'%').orWhere('a.asset_code','like','%'+options.q+'%'));
  const [{total}]=await base.clone().count('* as total');
  const items=await base.leftJoin('users as assignee','assignee.id','a.assignee_id').select('a.id','a.name','a.asset_code','a.ownership','a.type','a.status','a.assignee_id','a.personal_owner_id','a.is_archived','a.version','a.updated_at','assignee.full_name as assignee_name').orderBy('a.name').orderBy('a.id').limit(20).offset((options.page-1)*20);
  return{items:items.map(row=>({...row,assignee_name:row.assignee_name?displayName(row.assignee_name,'Người sử dụng'):null,is_archived:Boolean(row.is_archived)})),total:Number(total),page:options.page,pageSize:20,privacy:'Thiết bị cá nhân chỉ chủ sở hữu được xem; Admin không có quyền đọc mặc định.'};
}
export async function assetAssignees(user,query,database=db){
  const current=await actor(user,database);if(current.role!=='ADMIN')fail(403,'Chỉ Admin được tìm tài khoản để cấp phát.');
  if(Object.keys(query).some(key=>key!=='q')||(query.q!==undefined&&(typeof query.q!=='string'||query.q.length>120)))fail(400,'Từ khóa tài khoản không hợp lệ.');
  const q=String(query.q||'').trim(),base=database('users').where({is_active:true});if(q)base.where('full_name','like','%'+q+'%');
  const rows=await base.select('id','full_name','role').orderBy('full_name').orderBy('id').limit(20);
  return{items:rows.map(row=>({...row,full_name:displayName(row.full_name,'Tài khoản được duyệt')}))};
}
export async function readAsset(user,id,database=db){
  const current=await actor(user,database),asset=await visibleAssets(current,database).where('a.id',id).leftJoin('users as assignee','assignee.id','a.assignee_id').leftJoin('support_units as unit','unit.id','a.support_unit_id').select('a.*','assignee.full_name as assignee_name','unit.name as unit_name').first();if(!asset)missing();
  const rights=await permissions(current,asset,database);if(!rights.can_read)missing();
  const maintenanceQuery=database('asset_maintenance').where({asset_id:id}).select('id','performed_on','outcome','visibility','summary','next_due_on','created_at').orderBy('performed_on','desc').orderBy('created_at','desc').orderBy('id').limit(20);
  if(!rights.can_internal)maintenanceQuery.where('visibility','PUBLIC');
  const maintenance=await maintenanceQuery;
  const tickets=await database('ticket_asset_snapshots as s').join('tickets as t','t.id','s.ticket_id')
    .where('s.asset_id',id).whereIn('t.id',buildAuthorizedTicketQuery(database,current).select('tickets.id'))
    .distinct('t.id','t.ticket_code','t.title','t.status').orderBy('t.id','desc').limit(20);
  return{...projection(asset,rights),maintenance:maintenance.map(row=>({...row,performed_on:day(row.performed_on),next_due_on:day(row.next_due_on)})),tickets};
}
export async function assetHistory(user,id,beforeId,database=db){
  const current=await actor(user,database),asset=await visibleAssets(current,database).where('a.id',id).first('a.*');if(!asset)missing();const rights=await permissions(current,asset,database);if(!rights.can_read)missing();
  const query=database('asset_events').where({asset_id:id}).select('id','action','version','snapshot','created_at').orderBy('id','desc').limit(21);if(beforeId)query.where('id','<',beforeId);
  const rows=await query;return{items:rows.slice(0,20).map(row=>({...row,snapshot:rights.can_internal?parse(row.snapshot):{status:parse(row.snapshot).status||null}})),has_more:rows.length>20};
}
export async function saveAsset(user,id,input,database=db){
  try{return await database.transaction(async trx=>{
    const old=id?await trx('assets').where({id}).forUpdate().first():null;if(id&&!old)missing();const current=await actor(user,trx,true),payload=hash({action:id?'UPDATED':'CREATED',input});
    if(old){const rights=await permissions(current,old,trx,true);if(!rights.can_read)missing();if(!rights.can_edit)fail(403,'Chỉ chủ thiết bị cá nhân hoặc Admin tài sản tổ chức được sửa thông tin.');const replay=await eventReplay(trx,old,input,payload);if(replay)return replay;if(input.version!==old.version)stale();if(input.ownership!==old.ownership)fail(409,'Không đổi thiết bị cá nhân thành tài sản tổ chức hoặc ngược lại.');}
    else{if(input.version!==0)stale();if(input.ownership==='ORGANIZATION'&&current.role!=='ADMIN')fail(403,'Chỉ Admin được tạo tài sản tổ chức.');}
    await unitExists(input.support_unit_id,trx);
    if(input.ownership==='ORGANIZATION'){
      if((old?.assignee_id&&input.status==='IN_STOCK')||(!old?.assignee_id&&input.status==='IN_USE'))fail(409,'Dùng thao tác cấp phát/thu hồi để thay đổi người sử dụng.');
      if(input.is_archived&&old?.assignee_id)fail(409,'Thu hồi thiết bị trước khi lưu trữ tài sản tổ chức.');
    }
    const {version,request_id,...content}=input,fields={...content,specifications:JSON.stringify(content.specifications),code_scope:codeScope(current,content)};
    if(old){await trx('assets').where({id}).update(fields);return appendEvent(trx,current,old,'UPDATED',input,payload,content);}
    id=request_id;await trx('assets').insert({...fields,id,personal_owner_id:content.ownership==='PERSONAL'?current.id:null,assignee_id:null,created_by:current.id,creation_hash:payload,version:1}).onConflict('id').ignore();
    const created=await trx('assets').where({id}).forUpdate().first();if(!created)fail(409,'Mã thiết bị đã tồn tại trong phạm vi cá nhân hoặc tổ chức.','ASSET_CODE_EXISTS');if(created.created_by!==current.id||created.creation_hash!==payload)stale();
    if(await trx('asset_events').where({asset_id:id,request_id}).forShare().first())return{id,version:1,replayed:true};
    await trx('asset_events').insert({asset_id:id,request_id,payload_hash:payload,actor_id:current.id,action:'CREATED',version:1,snapshot:JSON.stringify(content)});await insertAuditLog({actor_id:current.id,action:'ASSET_CREATED',entity_type:'asset',entity_id:id,safe_metadata:{ownership:content.ownership}},trx);return{id,version:1};
  });}catch(error){if(error.code==='ER_DUP_ENTRY')fail(409,'Mã thiết bị đã tồn tại trong phạm vi cá nhân hoặc tổ chức.','ASSET_CODE_EXISTS');throw error;}
}
export async function allocateAsset(user,id,input,database=db){
  return database.transaction(async trx=>{
    // Match userService's Admin-first ascending order before any target-user lock.
    // Shared locks allow parallel allocations; role/status changes serialize safely.
    const admins=await trx('users').where({role:'ADMIN',is_active:true}).orderBy('id').select('id').forShare();
    if(!admins.some(row=>row.id===user.id))fail(403,'Chỉ Admin hiện hành được cấp phát hoặc thu hồi.');
    const asset=await trx('assets').where({id}).forUpdate().first();if(!asset)missing();const current=await actor(user,trx,true),rights=await permissions(current,asset,trx,true);if(!rights.can_allocate)fail(403,'Chỉ Admin được cấp phát hoặc thu hồi tài sản tổ chức.');
    const payload=hash({action:'ALLOCATION',input}),replay=await eventReplay(trx,asset,input,payload);if(replay)return replay;if(asset.version!==input.version)stale();if(asset.is_archived)fail(409,'Khôi phục tài sản đã lưu trữ trước khi cấp phát.');
    let changes;
    if(input.action==='ASSIGN'){
      if(asset.assignee_id||asset.status!=='IN_STOCK')fail(409,'Tài sản phải trong kho và chưa cấp phát.');
      if(!await findActiveUserForShare(input.assignee_id,{},trx))fail(400,'Người được cấp phát không hoạt động.');
      changes={assignee_id:input.assignee_id,status:'IN_USE'};
    }else{if(!asset.assignee_id)fail(409,'Tài sản chưa có người được cấp phát.');changes={assignee_id:null,status:input.condition};}
    await trx('assets').where({id}).update(changes);
    return appendEvent(trx,current,asset,input.action==='ASSIGN'?'ASSIGNED':'RECLAIMED',input,payload,{...changes,previous_assignee_id:asset.assignee_id,reason:input.reason});
  });
}
export async function addAssetMaintenance(user,id,input,database=db){
  return database.transaction(async trx=>{
    const asset=await trx('assets').where({id}).forUpdate().first();if(!asset)missing();const current=await actor(user,trx,true),rights=await permissions(current,asset,trx,true);if(!rights.can_read)missing();if(!rights.can_maintain)fail(403,'Bạn không có quyền ghi lịch sử bảo trì này.');
    const payload=hash({action:'MAINTENANCE',input}),replay=await eventReplay(trx,asset,input,payload);if(replay)return replay;if(asset.version!==input.version)stale();if(asset.is_archived)fail(409,'Thiết bị đang lưu trữ; khôi phục trước khi ghi bảo trì.');
    if(asset.ownership==='PERSONAL'&&input.visibility!=='INTERNAL')fail(400,'Lịch sử thiết bị cá nhân chỉ dành cho chủ sở hữu.');
    const {version,request_id,confirmed,...fields}=input;
    await trx('asset_maintenance').insert({...fields,id:request_id,asset_id:id,actor_id:current.id});
    return appendEvent(trx,current,asset,'MAINTENANCE',input,payload,fields);
  });
}
async function ticketAssetReader(current,ticket,database){
  if(current.id===ticket.reporter_id||current.role==='ADMIN')return true;
  if(current.role!=='IT_AGENT'||current.id!==ticket.assignee_id)return false;
  const routing=await ticketRoutingPermissions(database,current,ticket);return !routing||routing.can_read_internal;
}
export async function readTicketAssets(user,ticketId,beforeId,database=db){
  const current=await actor(user,database),ticket=await findAuthorizedTicketById(ticketId,current,database);if(!ticket)fail(404,'Không tìm thấy ticket.');
  if(!await ticketAssetReader(current,ticket,database))return{items:[],has_more:false,can_share:false};
  const query=database('ticket_asset_snapshots as s').join('users as author','author.id','s.shared_by').where('s.ticket_id',ticketId).select('s.id','s.asset_id','s.asset_version','s.snapshot','s.created_at','author.full_name as shared_by_name').orderBy('s.id','desc').limit(11);if(beforeId)query.where('s.id','<',beforeId);
  const rows=await query;return{items:rows.slice(0,10).map(row=>({...row,snapshot:parse(row.snapshot),shared_by_name:displayName(row.shared_by_name,'Người chia sẻ')})),has_more:rows.length>10,can_share:ticket.status!=='CLOSED'&&(current.id===ticket.reporter_id||current.role==='ADMIN'||current.id===ticket.assignee_id)};
}
export async function shareAssetToTicket(user,ticketId,input,database=db){
  return database.transaction(async trx=>{
    const ticket=await trx('tickets').where({id:ticketId}).forUpdate().first();if(!ticket)fail(404,'Không tìm thấy ticket.');
    if(ticket.status==='CLOSED')fail(409,'Không bổ sung snapshot vào ticket đã đóng.');
    const asset=await trx('assets').where({id:input.asset_id}).forShare().first();const current=await actor(user,trx,true);if(!asset)missing();const rights=await permissions(current,asset,trx,true);if(!rights.can_read)missing();
    await requireTicketAction(trx,current,ticket,'attach');
    if(!await ticketAssetReader(current,ticket,trx))fail(403,'Chỉ người gửi, người phụ trách hiện hành hoặc Admin được chia sẻ thông tin thiết bị.');
    if(asset.ownership==='PERSONAL'&&(asset.personal_owner_id!==ticket.reporter_id||current.id!==ticket.reporter_id))fail(403,'Thiết bị cá nhân chỉ được chủ sở hữu chia sẻ vào ticket của mình.');
    const payload=hash(input),old=await trx('ticket_asset_snapshots').where({request_id:input.request_id}).first();
    if(old){if(old.ticket_id!==ticketId||old.shared_by!==current.id||old.payload_hash!==payload)stale();return{id:old.id,replayed:true};}
    if(asset.version!==input.asset_version)stale();if(asset.is_archived)fail(409,'Không chia sẻ thiết bị đã lưu trữ.');
    const snapshot={name:asset.name,asset_code:asset.asset_code,type:asset.type,ownership:asset.ownership,...(input.include_specs?{specifications:parse(asset.specifications)}:{}),...(input.include_serial?{serial_number:asset.serial_number}:{})},snapshotHash=hash({asset_version:asset.version,snapshot});
    const duplicate=await trx('ticket_asset_snapshots').where({ticket_id:ticketId,asset_id:asset.id,shared_by:current.id,snapshot_hash:snapshotHash}).first();if(duplicate)return{id:duplicate.id,replayed:true};
    const [{total}]=await trx('ticket_asset_snapshots').where({ticket_id:ticketId}).count('* as total');if(Number(total)>=50)fail(409,'Một ticket hỗ trợ tối đa 50 snapshot thiết bị.');
    const [id]=await trx('ticket_asset_snapshots').insert({request_id:input.request_id,ticket_id:ticketId,asset_id:asset.id,asset_version:asset.version,shared_by:current.id,payload_hash:payload,snapshot_hash:snapshotHash,snapshot:JSON.stringify(snapshot)});
    await insertAuditLog({actor_id:current.id,action:'ASSET_SNAPSHOT_SHARED',entity_type:'ticket',entity_id:String(ticketId),safe_metadata:{asset_id:asset.id,asset_version:asset.version,include_specs:input.include_specs,include_serial:input.include_serial}},trx);
    return{id};
  });
}
