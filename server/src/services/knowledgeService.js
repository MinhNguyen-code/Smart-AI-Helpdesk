import {randomUUID} from 'node:crypto';
import {db} from '../db/index.js';
import {fail} from '../errors/AppError.js';
import {insertAuditLog} from '../repositories/auditRepository.js';
import {findAuthorizedTicketById,findAuthorizedTicketByIdForUpdate} from '../repositories/ticketRepository.js';
import {publishedQuery,publicColumns,filterKnowledge,revisionFields} from '../repositories/knowledgeRepository.js';
import {getTicketDetailForUser} from './ticketService.js';
import {redactSensitiveText} from '../utils/privacy.js';
import {resolveDateRange} from '../utils/dateRange.js';
const staff=user=>['ADMIN','IT_AGENT'].includes(user?.role);
const missing=()=>fail(404,'Không tìm thấy bài viết được phép xem.','KNOWLEDGE_NOT_FOUND');
const present=row=>({...row,steps:row.body.split('\n').filter(line=>line.trim()),status:'PUBLISHED'});
async function actor(user,trx,admin=false){
 const current=await trx('users').where({id:user.id,is_active:true}).select('id','role').forShare().first();
 if(!current)fail(401,'Tài khoản không còn hoạt động.','ACCOUNT_INACTIVE');
 if(admin?current.role!=='ADMIN':!staff(current))fail(403,'Không đủ quyền quản lý tri thức.','KNOWLEDGE_FORBIDDEN');return current;
}
async function editable(user,id,trx){const article=await trx('knowledge_articles').where({id}).forUpdate().first();if(!article||(user.role!=='ADMIN'&&article.created_by!==user.id))missing();return article;}
async function event(trx,user,article,type,note=''){
 await trx('knowledge_events').insert({article_id:article.id,actor_id:user.id,event_type:type,revision:article.current_revision,note});
 await insertAuditLog({actor_id:user.id,action:'KNOWLEDGE_'+type,entity_type:'knowledge_article',entity_id:String(article.id),safe_metadata:{version:article.version,revision:article.current_revision}},trx);
}
async function activeCategory(trx,id){if(!await trx('knowledge_categories').where({id,is_active:true}).forShare().first())fail(400,'Chọn danh mục đang hoạt động.','KNOWLEDGE_CATEGORY_INACTIVE');}
export async function listKnowledge(user,options,database=db){
 if(options.page>1000)fail(400,'Trang vượt giới hạn.','INVALID_KNOWLEDGE_INPUT');
 const query=filterKnowledge(publishedQuery(database,user),options);const [{total}]=await query.clone().count('a.id as total');
 const items=await query.select(publicColumns).orderBy('a.published_at','desc').orderBy('a.id','desc').limit(12).offset((options.page-1)*12);
 return{items:items.map(present),total:Number(total),page:options.page,pageSize:12};
}
export async function getKnowledge(user,id,database=db){
 const row=await publishedQuery(database,user).where('a.id',id).select(publicColumns).first();if(!row)missing();
 const [stats]=await database('knowledge_feedback').where({article_id:id,revision:row.version}).select(database.raw('COUNT(*) AS responses,COALESCE(SUM(helpful=1),0) AS helpful_yes,COALESCE(SUM(helpful=0),0) AS helpful_no,COALESCE(SUM(resolved=1),0) AS resolved_yes,COALESCE(SUM(resolved=0),0) AS resolved_no'));
 const own=await database('knowledge_feedback').where({article_id:id,revision:row.version,user_id:user.id}).select('helpful','resolved').first();
 return{...present(row),feedback:Object.fromEntries(Object.entries(stats).map(([k,v])=>[k,Number(v)])),my_feedback:own?{helpful:own.helpful==null?null:Boolean(own.helpful),resolved:own.resolved==null?null:Boolean(own.resolved)}:{helpful:null,resolved:null}};
}
export function knowledgeCategories(user,database=db){const query=database('knowledge_categories').select('id','slug','name','description','is_active','version').orderBy('name');return user.role==='ADMIN'?query:query.where('is_active',true);}
export async function recordKnowledgeUsage(user,id,input,database=db){
 if(!input||Object.keys(input).some(key=>!['revision','action'].includes(key))||!Number.isSafeInteger(input.revision)||input.revision<1||!['DIAGNOSTIC','TICKET'].includes(input.action))fail(400,'Dữ liệu tái sử dụng không hợp lệ.');
 return database.transaction(async trx=>{const current=await trx('users').where({id:user.id,is_active:true}).select('id','role').forShare().first();if(!current)fail(401,'Tài khoản không hoạt động.');const article=await publishedQuery(trx,current).where({'a.id':id,'r.revision':input.revision}).select('a.id').forShare().first();if(!article)missing();await trx('knowledge_usage').insert({article_id:id,revision:input.revision,user_id:current.id,action:input.action,day:new Date().toISOString().slice(0,10)}).onConflict(['article_id','revision','user_id','action','day']).ignore();return{recorded:true};});
}
export async function knowledgeUsageMetrics(user,query,database=db){if(user.role!=='ADMIN')fail(403,'Báo cáo dành cho quản trị viên.');const range=resolveDateRange(query);const row=await database('knowledge_usage').where('day','>=',range.start).where('day','<',range.endExclusive).count('* as reuses').countDistinct('article_id as articles').first();return{range,reuses:Number(row.reuses),articles:Number(row.articles),formula:'Một lượt chuyển hướng được ghi nhận trên mỗi người dùng/bài/phiên bản/hành động/ngày UTC; DIAGNOSTIC hoặc TICKET, không phải tổng lượt đọc.'};}
export async function manageKnowledge(user,options,database=db){
 if(!staff(user))fail(403,'Trang này dành cho nhân viên IT.');
 const query=filterKnowledge(database('knowledge_articles as a').join('knowledge_categories as c','c.id','a.category_id'),options,'a');if(user.role!=='ADMIN')query.where('a.created_by',user.id);
 if(options.status){if(!['DRAFT','IN_REVIEW','PUBLISHED','ARCHIVED'].includes(options.status))fail(400,'Trạng thái không hợp lệ.');query.where('a.status',options.status);}
 if(options.page>1000)fail(400,'Trang vượt giới hạn.');const [{total}]=await query.clone().count('a.id as total');
 const items=await query.select('a.id','a.title','a.summary','a.status','a.audience','a.version','a.current_revision','a.published_revision','a.updated_at','c.name as category_name').orderBy('a.updated_at','desc').orderBy('a.id','desc').limit(12).offset((options.page-1)*12);
 return{items,total:Number(total),page:options.page,pageSize:12};
}
export async function editKnowledge(user,id,database=db){
 return database.transaction(async trx=>{const current=await actor(user,trx);return editable(current,id,trx);});
}
export async function sourceTicketKnowledge(user,id,database=db){
 if(!staff(user))fail(403,'Trang này dành cho nhân viên IT.');const ticket=await getTicketDetailForUser(user,id,database);
 if(!['RESOLVED','CLOSED'].includes(ticket.status))fail(409,'Chỉ tạo hướng dẫn từ ticket đã giải quyết.','KNOWLEDGE_SOURCE_UNRESOLVED');
 const comments=(ticket.comments||[]).filter(row=>row.visibility==='public');const resolution=comments.at(-1)?.message||'Bổ sung giải pháp công khai đã được xác minh.';
 return{title:redactSensitiveText('Giải pháp: '+ticket.title).slice(0,180),summary:'',body:redactSensitiveText(`Triệu chứng: ${ticket.title}\n\nGiải pháp công khai cần kiểm tra trước khi chia sẻ rộng:\n${resolution}\n\nCách kiểm chứng: bổ sung các bước thực sự đã kiểm tra.`).slice(0,18000),source_ticket_id:id};
}
export async function saveKnowledge(user,id,input,database=db){
 try{return await database.transaction(async trx=>{
  // Ticket lock before actor matches the ticket-work lock order on from-ticket creation.
  let source;if(!id&&input.source_ticket_id){source=await findAuthorizedTicketByIdForUpdate(input.source_ticket_id,user,trx);if(!source)missing();if(!['RESOLVED','CLOSED'].includes(source.status))fail(409,'Ticket nguồn chưa giải quyết.','KNOWLEDGE_SOURCE_UNRESOLVED');}
  const current=await actor(user,trx);
  if(source&&!await findAuthorizedTicketById(source.id,current,trx))missing();
  const creationKey=!id&&input.request_id?`request:${current.id}:${input.request_id}`:null;
  if(creationKey){const previous=await trx('knowledge_articles').where({legacy_key:creationKey,created_by:current.id}).first();if(previous){const original=await trx('knowledge_revisions').where({article_id:previous.id,revision:1}).first();if(!original||['title','summary','body','category_id','audience'].some(key=>original[key]!==input[key])||(previous.source_ticket_id||null)!==(input.source_ticket_id||null))fail(409,'Mã gửi đã được dùng cho nội dung khác.','KNOWLEDGE_REQUEST_REUSED');return{id:previous.id,version:previous.version,current_revision:previous.current_revision,replayed:true};}}
  const before=id?await editable(current,id,trx):null;
  if(before&&before.version!==input.version)fail(409,'Bài viết đã thay đổi. Bản nháp của bạn vẫn được giữ.','STALE_KNOWLEDGE_VERSION');
  if(before&&['IN_REVIEW','ARCHIVED'].includes(before.status))fail(409,'Rút bài về nháp trước khi sửa hoặc tạo bài mới nếu đã lưu trữ.','KNOWLEDGE_NOT_EDITABLE');
  await activeCategory(trx,input.category_id);
  const fields=Object.fromEntries(['title','summary','body','category_id','audience'].map(key=>[key,input[key]]));
  let article;
  if(before){article={...before,...fields,status:'DRAFT',version:before.version+1,current_revision:before.current_revision+1,updated_by:current.id,review_note:null,updated_at:new Date()};await trx('knowledge_articles').where({id}).update({...fields,status:article.status,version:article.version,current_revision:article.current_revision,updated_by:current.id,review_note:null,updated_at:article.updated_at});}
  else{const[newId]=await trx('knowledge_articles').insert({...fields,legacy_key:creationKey,created_by:current.id,updated_by:current.id,source_ticket_id:source?.id||null});article={...fields,id:newId,current_revision:1,version:1,status:'DRAFT'};}
  await trx('knowledge_revisions').insert(revisionFields(article,current,input.change_note));await event(trx,current,article,before?'REVISION_SAVED':'CREATED',input.change_note);return{id:article.id,version:article.version,current_revision:article.current_revision};
 });}catch(error){if(error.code==='ER_DUP_ENTRY')fail(409,'Yêu cầu có thể đã được lưu. Thử lại với cùng bản nháp để đọc kết quả.','KNOWLEDGE_REQUEST_CONFLICT');throw error;}
}
export async function transitionKnowledge(user,id,input,database=db){
 return database.transaction(async trx=>{
  const current=await actor(user,trx,['publish','request_changes','archive'].includes(input.action));const article=await editable(current,id,trx);
  if(article.version!==input.version)fail(409,'Bài viết đã thay đổi. Tải lại trước khi thao tác.','STALE_KNOWLEDGE_VERSION');
  const transitions={submit:['DRAFT','IN_REVIEW'],withdraw:['IN_REVIEW','DRAFT'],publish:['IN_REVIEW','PUBLISHED'],request_changes:['IN_REVIEW','DRAFT']};
  if(article.status==='ARCHIVED'||(input.action!=='archive'&&article.status!==transitions[input.action]?.[0]))fail(409,'Chuyển trạng thái không hợp lệ.','INVALID_KNOWLEDGE_TRANSITION');
  if(input.action==='publish')await activeCategory(trx,article.category_id);
  const changes={status:input.action==='archive'?'ARCHIVED':transitions[input.action][1],version:article.version+1,updated_by:current.id,updated_at:new Date(),review_note:input.note||null};
  if(input.action==='publish'){changes.published_revision=article.current_revision;changes.published_at=new Date();}
  await trx('knowledge_articles').where({id}).update(changes);await event(trx,current,{...article,...changes},input.action.toUpperCase(),input.note);return{id,version:changes.version,status:changes.status};
 });
}
export async function knowledgeHistory(user,id,before,database=db){
 const row=await editKnowledge(user,id,database);
 const revisions=await database('knowledge_revisions').where('article_id',row.id).modify(q=>{if(before)q.where('revision','<',before);}).select('revision','title','summary','body','category_id','audience','change_note','created_at').orderBy('revision','desc').limit(11);
 const events=await database('knowledge_events').where('article_id',id).select('event_type','revision','note','created_at').orderBy('id','desc').limit(20);
 return{items:revisions.slice(0,10),has_more:revisions.length>10,next_before:revisions.length>10?revisions[9].revision:null,events};
}
export async function saveKnowledgeFeedback(user,id,input,database=db){
 return database.transaction(async trx=>{
  const article=await trx('knowledge_articles').where({id}).forUpdate().first();if(!article)missing();
  const current=await trx('users').where({id:user.id,is_active:true}).select('id','role').forShare().first();if(!current)fail(401,'Tài khoản không hoạt động.');
  if(!await publishedQuery(trx,current).where('a.id',id).first('a.id'))missing();
  if(article.published_revision!==input.revision)fail(409,'Đã có phiên bản xuất bản mới. Tải lại bài trước khi đánh giá.','STALE_KNOWLEDGE_REVISION');
  const fields=Object.fromEntries(['helpful','resolved'].filter(k=>Object.hasOwn(input,k)).map(k=>[k,input[k]]));
  await trx('knowledge_feedback').insert({article_id:id,revision:input.revision,user_id:current.id,...fields}).onConflict(['article_id','revision','user_id']).merge({...fields,updated_at:new Date()});return{saved:true};
 });
}
export async function saveKnowledgeCategory(user,id,input,database=db){
 return database.transaction(async trx=>{const current=await actor(user,trx,true);let categoryId=id;
  if(id){const before=await trx('knowledge_categories').where({id}).forUpdate().first();if(!before)missing();if(before.version!==input.version)fail(409,'Danh mục đã thay đổi.','STALE_KNOWLEDGE_VERSION');await trx('knowledge_categories').where({id}).update({name:input.name,description:input.description,is_active:input.is_active,version:before.version+1,updated_at:new Date()});}
  else{[categoryId]=await trx('knowledge_categories').insert({slug:'category-'+randomUUID(),name:input.name,description:input.description});}
  await insertAuditLog({actor_id:current.id,action:'KNOWLEDGE_CATEGORY_SAVED',entity_type:'knowledge_category',entity_id:String(categoryId)},trx);return{id:categoryId};
 });
}
export async function retrieveKnowledge(user,prompt,database=db){
 const words=String(prompt).replace(/[^\p{L}\p{N}\s]/gu,' ').split(/\s+/).filter(word=>word.length>=3).slice(0,8);if(!words.length)return[];
 const query=publishedQuery(database,user);query.where(q=>{for(const word of words)q.orWhere('r.title','like','%'+word+'%').orWhere('r.summary','like','%'+word+'%');});
 return(await query.select(publicColumns).orderBy('a.published_at','desc').limit(3)).map(row=>({id:row.id,version:row.version,title:row.title,body:redactSensitiveText(row.body).slice(0,1800)}));
}
