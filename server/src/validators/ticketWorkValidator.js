import {fail} from '../errors/AppError.js';
import {redactSensitiveText} from '../utils/privacy.js';
import {workTemplates} from '../policies/ticketWorkPolicy.js';
const invalid=()=>fail(400,'Nội dung hồ sơ xử lý không hợp lệ.','INVALID_WORK_INPUT');
const integer=(v,min=0)=>Number.isSafeInteger(v)&&v>=min;
export function validateWorkInput(body){
 const fields=['location','asset_label','diagnosis','root_cause','actions_taken','verification','public_summary','follow_up'];
 if(!body||Object.keys(body).some(key=>!['version','ticket_version','template_key','checks','override_reason',...fields].includes(key))||!integer(body.version)||!integer(body.ticket_version,1)||!Object.hasOwn(workTemplates,body.template_key))invalid();
 const result={version:body.version,ticket_version:body.ticket_version,template_key:body.template_key};
 for(const key of fields){const value=body[key]??'';if(typeof value!=='string'||value.length>(['location','asset_label'].includes(key)?160:4000))invalid();result[key]=redactSensitiveText(value.trim());}
 const definitions=workTemplates[body.template_key].checks;
 if(!Array.isArray(body.checks)||body.checks.length!==definitions.length||new Set(body.checks.map(row=>row?.key)).size!==definitions.length)invalid();
 result.checks=body.checks.map(row=>{if(!row||Object.keys(row).some(key=>!['key','result','note'].includes(key))||!definitions.some(check=>check.key===row.key)||!['TODO','DONE','NOT_APPLICABLE'].includes(row.result)||typeof(row.note??'')!=='string'||(row.note||'').length>800)invalid();return{key:row.key,result:row.result,note:redactSensitiveText((row.note||'').trim())};});
 if(body.override_reason!==undefined&&(typeof body.override_reason!=='string'||body.override_reason.length>1000))invalid();
 result.override_reason=redactSensitiveText((body.override_reason||'').trim());return result;
}
export function validateWorkEntry(body){
 if(!body||Object.keys(body).some(key=>!['ticket_version','entry_type','body','client_message_id','override_reason'].includes(key))||!integer(body.ticket_version,1)||!['DIAGNOSIS','ACTION','VERIFICATION','COORDINATION'].includes(body.entry_type)||typeof body.body!=='string'||body.body.trim().length<5||body.body.length>4000||typeof body.client_message_id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.client_message_id)||typeof(body.override_reason??'')!=='string'||(body.override_reason||'').length>1000)invalid();
 return{...body,body:redactSensitiveText(body.body.trim()),override_reason:redactSensitiveText((body.override_reason||'').trim())};
}
