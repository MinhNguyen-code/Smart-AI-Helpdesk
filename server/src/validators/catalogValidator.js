import {fail} from '../errors/AppError.js';
import {redactSensitiveText} from '../utils/privacy.js';
const invalid=()=>fail(400,'Dữ liệu dịch vụ không hợp lệ.','INVALID_CATALOG_INPUT');
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
const text=(value,max,required=true)=>{if(typeof value!=='string'||value.length>max||(required&&!value.trim()))invalid();return redactSensitiveText(value.trim());};
export const catalogId=value=>{const id=Number(value);if(!Number.isSafeInteger(id)||id<1)invalid();return id;};
const exact=(value,keys)=>{if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!keys.includes(key)))invalid();};
export function validateService(body,editing=false){
 exact(body,['name','description','conditions','category_id','owner_unit_id','approval_required','sla_priority','form_schema','is_active',editing?'version':'request_id']);
 const fields={name:text(body.name,180),description:text(body.description,4000),conditions:text(body.conditions,2000,false),category_id:catalogId(body.category_id),owner_unit_id:body.owner_unit_id==null?null:catalogId(body.owner_unit_id)};
 if(typeof body.approval_required!=='boolean'||typeof body.is_active!=='boolean'||(body.sla_priority!=null&&!['P1','P2','P3','P4'].includes(body.sla_priority))||!Array.isArray(body.form_schema)||body.form_schema.length>8)invalid();
 const keys=new Set();fields.form_schema=body.form_schema.map(row=>{exact(row,['key','label','type','required','options']);if(typeof row.key!=='string'||!/^[a-z][a-z0-9_]{0,39}$/.test(row.key)||['__proto__','constructor','prototype'].includes(row.key)||keys.has(row.key)||!['text','textarea','select','date'].includes(row.type)||typeof row.required!=='boolean')invalid();keys.add(row.key);const label=text(row.label,120);let options=[];if(row.type==='select'){if(!Array.isArray(row.options)||!row.options.length||row.options.length>12)invalid();options=row.options.map(value=>text(value,120));if(new Set(options).size!==options.length)invalid();}else if(row.options?.length)invalid();return{key:row.key,label,type:row.type,required:row.required,options};});
 Object.assign(fields,{approval_required:body.approval_required,is_active:body.is_active,sla_priority:body.sla_priority||null});
 if(editing)return{...fields,version:catalogId(body.version)};if(!uuid(body.request_id))invalid();return{...fields,request_id:body.request_id.toLowerCase()};
}
export function validateServiceRequest(body){exact(body,['request_id','service_version','answers','summary','conditions_accepted']);if(!uuid(body.request_id)||body.conditions_accepted!==true)invalid();exact(body.answers,Object.keys(body.answers||{}));if(Object.keys(body.answers).length>8)invalid();const answers=Object.fromEntries(Object.entries(body.answers).sort(([a],[b])=>a.localeCompare(b)).map(([key,value])=>[key,text(value,1000,false)]));return{request_id:body.request_id.toLowerCase(),service_version:catalogId(body.service_version),summary:text(body.summary,1000),answers,conditions_accepted:true};}
export function validateServiceAnswers(schema,answers){
 if(Object.keys(answers).some(key=>!schema.some(row=>row.key===key)))invalid();
 for(const field of schema){const value=Object.hasOwn(answers,field.key)?answers[field.key]:'';if(field.required&&!value)invalid();if(value&&field.type==='select'&&!field.options.includes(value))invalid();if(value&&field.type==='date'&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value+'T00:00:00Z'))||new Date(value+'T00:00:00Z').toISOString().slice(0,10)!==value))invalid();}
 return answers;
}
export function validateApproval(body){exact(body,['version','decision','note','confirmed']);if(!['APPROVED','REJECTED'].includes(body.decision)||body.confirmed!==true)invalid();return{version:catalogId(body.version),decision:body.decision,note:text(body.note,1000)};}
