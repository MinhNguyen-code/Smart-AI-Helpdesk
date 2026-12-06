import {fail} from '../errors/AppError.js';
import {redactSensitiveText} from '../utils/privacy.js';
const bad=()=>fail(400,'Dữ liệu tri thức không hợp lệ.','INVALID_KNOWLEDGE_INPUT');
export function knowledgeId(value){const n=Number(value);if(!/^[1-9]\d*$/.test(String(value))||!Number.isSafeInteger(n)||n>2147483647)bad();return n;}
const text=(value,min,max)=>{if(typeof value!=='string'||value.trim().length<min||value.length>max)bad();return redactSensitiveText(value.trim());};
export function knowledgeContent(body,editing=false){
 if(!body||Object.keys(body).some(k=>!['title','summary','body','category_id','audience','change_note',...(editing?['version']:['source_ticket_id','request_id'])].includes(k)))bad();
 const result={title:text(body.title,5,180),summary:text(body.summary||'',0,500),body:text(body.body,20,20000),category_id:knowledgeId(body.category_id),audience:body.audience||'ALL',change_note:text(body.change_note||'',0,1000)};
 if(!['ALL','STAFF'].includes(result.audience))bad();
 if(editing)result.version=knowledgeId(body.version);else if(body.source_ticket_id!=null)result.source_ticket_id=knowledgeId(body.source_ticket_id);
 if(!editing&&body.request_id!=null){if(typeof body.request_id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.request_id))bad();result.request_id=body.request_id.toLowerCase();}
 return result;
}
export function knowledgeAction(body){
 if(!body||Object.keys(body).some(k=>!['action','version','note','confirmed'].includes(k))||!['submit','withdraw','publish','request_changes','archive'].includes(body.action))bad();
 if(body.action==='publish'&&body.confirmed!==true)bad();
 return{action:body.action,version:knowledgeId(body.version),note:text(body.note||'',body.action==='request_changes'?5:0,1000)};
}
export function knowledgeFeedback(body){
 if(!body||Object.keys(body).some(k=>!['revision','helpful','resolved'].includes(k))||(!Object.hasOwn(body,'helpful')&&!Object.hasOwn(body,'resolved')))bad();
 const result={revision:knowledgeId(body.revision)};
 for(const field of ['helpful','resolved'])if(Object.hasOwn(body,field)){if(typeof body[field]!=='boolean')bad();result[field]=body[field];}
 return result;
}
export function knowledgeCategory(body,editing=false){
 if(!body||Object.keys(body).some(k=>!(editing?['name','description','is_active','version']:['name','description']).includes(k)))bad();
 const result={name:text(body.name,2,120),description:text(body.description||'',0,500)};
 if(editing){if(typeof body.is_active!=='boolean')bad();result.is_active=body.is_active;result.version=knowledgeId(body.version);}
 return result;
}
export function knowledgeList(query){
 if(Object.keys(query).some(k=>!['search','category_id','page','status'].includes(k)))bad();
 return{search:text(query.search||'',0,100),category_id:query.category_id?knowledgeId(query.category_id):null,page:query.page?knowledgeId(query.page):1,status:query.status||null};
}
