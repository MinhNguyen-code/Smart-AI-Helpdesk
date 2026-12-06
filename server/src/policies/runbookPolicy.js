import {fail} from '../errors/AppError.js';
export const parseRunbook=value=>typeof value==='string'?JSON.parse(value):value;
export function runbookReadiness(execution){
 if(execution.disposition==='CANCELLED')return{ready:false,cancelled:true,missing:[]};
 const snapshot=parseRunbook(execution.snapshot),progress=parseRunbook(execution.progress),missing=[];
 for(const step of snapshot.steps){const row=progress.find(item=>item.key===step.key);if(!row||!['PASS','NOT_APPLICABLE'].includes(row.result)||(step.required&&row.result!=='PASS')||(row.result==='NOT_APPLICABLE'&&String(row.note||'').trim().length<5)||(row.result==='PASS'&&String(row.evidence||'').trim().length<5))missing.push(step.title);}
 if(!execution.completion_confirmed||String(execution.completion_note||'').trim().length<10)missing.push('Xác nhận điều kiện hoàn thành và kết quả kiểm chứng');return{ready:!missing.length,missing};
}
export function assertRunbookCompletion(execution){if(!runbookReadiness(execution).ready)fail(409,'Hoàn tất kết quả từng bước và kiểm chứng trước khi xác nhận runbook.','RUNBOOK_INCOMPLETE');}
