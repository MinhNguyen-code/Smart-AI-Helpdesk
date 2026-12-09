import { db } from '../db/index.js';
import { fail } from '../errors/AppError.js';
import { buildAuthorizedTicketQuery, filterTicketList, scopeTicketList, sortTicketList } from '../repositories/ticketRepository.js';
import { routingEnabled } from '../policies/routingPolicy.js';
import { redactSensitiveText, displayName } from '../utils/privacy.js';
import { getUserNotificationInbox } from './notificationService.js';
export function filteredTicketQuery(user, options, filters, database=db) {
  const query=filterTicketList(scopeTicketList(database,buildAuthorizedTicketQuery(database,user),user,options.scope,routingEnabled()),options);
  if(filters.status)query.where('status',filters.status);
  if(filters.routing_status)query.where('routing_status',filters.routing_status);
  return query;
}
export async function ticketFilterChoices(user,database=db){
  if(user.role==='END_USER')fail(403,'Staff required');
  let units=database('support_units').select('id','name').orderBy('name');
  if(user.role==='IT_AGENT')units.whereIn('id',database('support_unit_memberships').where('user_id',user.id).select('unit_id'));
  return {units:await units};
}
export function csvCell(value){
  const text=redactSensitiveText(String(value??''));
  const safe=/^[\s]*[=+\-@]/.test(text)?`'${text}`:text;
  return `"${safe.replaceAll('"','""')}"`;
}
export async function exportAuthorizedTickets(user,options,filters,database=db){
  if(user.role==='END_USER')fail(403,'Xuất hồ sơ dành cho nhân viên được cấp quyền.');
  const items=await sortTicketList(filteredTicketQuery(user,options,filters,database),options.sort).limit(5000);
  const ids=[...new Set(items.flatMap(row=>[row.reporter_id,row.assignee_id]).filter(Boolean))];
  const [users,categories,units]=await Promise.all([ids.length?database('users').whereIn('id',ids).select('id','full_name'):[],database('categories').select('id','name'),database('support_units').select('id','name')]);
  const name=(rows,id,key='name')=>rows.find(row=>row.id===id)?.[key]||'';
  const headings=['Mã ticket','Tiêu đề','Danh mục','Người gửi','Đội hỗ trợ','Kỹ thuật viên','Ưu tiên','Trạng thái','Hạn xử lý','Ngày tạo','Cập nhật'];
  return '\ufeff'+[headings,...items.map(t=>[t.ticket_code,t.title,name(categories,t.category_id),displayName(name(users,t.reporter_id,'full_name')),name(units,t.owner_unit_id),t.assignee_id?displayName(name(users,t.assignee_id,'full_name')):'Chưa phân công',t.priority,t.status,t.resolution_deadline_at,t.created_at,t.updated_at])].map(row=>row.map(csvCell).join(',')).join('\r\n');
}
export async function getOwnSupportPortal(user,database=db){
  if(user.role!=='END_USER')fail(403,'Cổng hỗ trợ dành cho người dùng.');
  const [counts,recent,inbox]=await Promise.all([
    database('tickets').where('reporter_id',user.id).select('status').count('* as count').groupBy('status'),
    database('tickets as t').leftJoin('users as a','a.id','t.assignee_id').where('t.reporter_id',user.id)
      .select('t.id','t.ticket_code','t.title','t.status','t.updated_at','t.assignee_id','a.full_name as assignee_name').orderBy('t.updated_at','desc').limit(6),
    getUserNotificationInbox(user.id,database),
  ]);
  return {counts:Object.fromEntries(counts.map(row=>[row.status,Number(row.count)])),recent:recent.map(row=>({...row,assignee_name:row.assignee_id?displayName(row.assignee_name):null})),
    updates:inbox.items.filter(item=>item.ticket_id||item.conversation_id).slice(0,8),unread:inbox.unreadCount};
}
export async function getAgentWorkspace(user,database=db){
  if(user.role!=='IT_AGENT')fail(403,'Không gian dành cho kỹ thuật viên.');
  const activeQueue=buildAuthorizedTicketQuery(database,user)
    .whereIn('status',['OPEN','IN_PROGRESS','PENDING_USER'])
    .where(scope=>scope.where('assignee_id',user.id).orWhere(unassigned=>unassigned.whereNull('assignee_id')
      .where(team=>team.whereNull('owner_unit_id').orWhereIn('owner_unit_id',database('support_unit_memberships as member')
        .join('support_units as unit','unit.id','member.unit_id').where({'member.user_id':user.id,'unit.is_active':true}).select('unit.id')))));
  const [counts,recent,teams]=await Promise.all([
    buildAuthorizedTicketQuery(database,user).where('assignee_id',user.id).select('status').count('* as count').groupBy('status'),
    activeQueue.select('id','ticket_code','title','status','priority','assignee_id','first_response_at','response_deadline_at','resolved_at','resolution_deadline_at')
      .orderByRaw(`LEAST(
        COALESCE(CASE WHEN first_response_at IS NULL THEN response_deadline_at END, '9999-12-31'),
        COALESCE(CASE WHEN status <> 'PENDING_USER' AND resolved_at IS NULL THEN resolution_deadline_at END, '9999-12-31')
      ) ASC`).orderBy('priority','asc').orderBy('created_at','asc').orderBy('id','asc').limit(12),
    database('support_unit_memberships as m').join('support_units as u','u.id','m.unit_id').where({'m.user_id':user.id,'u.is_active':true}).select('u.id','u.name'),
  ]);
  return{counts:Object.fromEntries(counts.map(row=>[row.status,Number(row.count)])),recent,teams};
}
