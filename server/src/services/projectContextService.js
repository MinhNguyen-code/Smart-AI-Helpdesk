import {db} from '../db/index.js';
import {fail} from '../errors/AppError.js';
import {redactSensitiveText} from '../utils/privacy.js';
import {visibleItServices} from '../repositories/serviceStatusRepository.js';
import {catalogList} from './catalogService.js';
import {readDiagnostic} from './diagnosticService.js';
import {readTicketAssets} from './assetService.js';
import {getTicketWork} from './ticketWorkService.js';
import {incidentsForTicket,readIncident} from './incidentService.js';

export const safeContextText=(value,max=600)=>redactSensitiveText(String(value??'')).slice(0,max);
const safe=safeContextText;
const fold=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').toLowerCase();
export function copilotTopic(prompt){const p=fold(prompt);return /wifi|wi-fi|mang|network|vpn|internet/.test(p)?'NETWORK':/may in|printer/.test(p)?'PERIPHERAL':/dang nhap|tai khoan|password|account|sso/.test(p)?'ACCESS':/lms|phan mem|application|software/.test(p)?'SOFTWARE':/cham|windows|system|treo/.test(p)?'SYSTEM':/thiet bi|hardware|pin|man hinh/.test(p)?'HARDWARE':null;}
export const metricIntent=prompt=>/\bkpi\b|\bmttr\b|\bmtta\b|analytics|thong ke|bao cao|ton dong|sla.*he thong|tu phuc vu|self.?service|csat|hai long|tai tri thuc|knowledge reuse|mo lai ticket|reopen|su co lap|lap lai|tai theo doi|tai cua doi|tai cua (cac|tung) doi|tai theo tung doi|co bao nhieu su co|recurrence|team\s+workload|workload\s+by\s+team|team\s+capacity|workload.*team|phan bo.*doi/i.test(fold(prompt));
export function knowledgeSearchPrompt(prompt){const stop=new Set(['khong','ket','noi','may','tinh','cua','toi','bi','mot','can','duoc','hay','va','ticket','ho','tro','loi','chua','nhu','the','nao','huong','dan','how','the','my','is','not','please']);const meaningful=String(prompt||'').split(/\s+/).filter(word=>!stop.has(fold(word))).join(' ');const topic={NETWORK:'WiFi VPN',SYSTEM:'Windows',HARDWARE:'hardware',SOFTWARE:'LMS software',ACCESS:'đăng nhập',PERIPHERAL:'printer máy in'}[copilotTopic(prompt)];return `${topic||''} ${meaningful}`.trim();}
export function knowledgeMatchesTopic(row,prompt){const topic=copilotTopic(prompt),text=fold(`${row.title} ${row.body}`);const match={NETWORK:/wi[ -]?fi|vpn|mang|network|internet/,SYSTEM:/windows|he thong|system/,HARDWARE:/phan cung|hardware|pin|man hinh/,SOFTWARE:/phan mem|ung dung|lms|software/,ACCESS:/tai khoan|dang nhap|account|sso/,PERIPHERAL:/may in|printer|ngoai vi/}[topic];return!match||match.test(text);}
export const contextSource=(kind,id,label,href,version)=>({kind,id,label:safe(label,100),href,...(version==null?{}:{version})});
// Provider allowlist excludes identifiers, people, serial, notes and location
// even when the original immutable ticket snapshot contains these fields.
export function assetContextProjection(row){const s=row.snapshot||{},spec=s.specifications||{};return{snapshot_id:row.id,asset_version:row.asset_version,created_at:row.created_at,type:s.type,ownership:s.ownership,specifications:Object.fromEntries(['manufacturer','model','cpu','memory','storage','os'].filter(key=>spec[key]).map(key=>[key,safe(spec[key],100)])),provenance:'User-selected immutable snapshot; self-reported, not a hardware measurement'};}
export function diagnosticContextProjection(row){return{id:row.id,category:row.category,rule_version:row.rule_version,created_at:row.created_at,symptoms:safe(row.symptoms,500),outcome:row.outcome,device:row.context?.device,platform:row.context?.platform,started:row.context?.started,answers:row.answers,actions:(row.action_results||[]).slice(0,6).map(item=>({key:item.key,result:item.result,note:safe(item.note,180)})),provenance:'Saved user observations/outcome under recorded rule version; not a confirmed cause'};}

export async function addProjectContext(context,user,input,database=db){
  const source=contextSource,sources=context.sources,topic=copilotTopic(input.prompt),ticketId=input.ticket_id;
  if(user.role==='END_USER'&&(input.include_work||input.include_investigations))fail(403,'Ngữ cảnh kỹ thuật nội bộ không dành cho người dùng cuối.');
  if(ticketId&&input.include_assets){const view=await readTicketAssets(user,ticketId,undefined,database);context.assets=view.items.slice(0,3).map(assetContextProjection);if(context.assets.length)sources.push(source('ASSET_SNAPSHOT',ticketId,'Cấu hình đã chia sẻ trong ticket',null));}
  if(ticketId&&input.include_work){const view=await getTicketWork(user,ticketId,{},database);if(!Object.hasOwn(view,'record'))fail(403,'Bạn không có quyền đọc hồ sơ kỹ thuật này.');const r=view.record;context.work=r?Object.fromEntries(['diagnosis','root_cause','actions_taken','verification','published_summary'].filter(key=>r[key]).map(key=>[key,safe(r[key],600)])):null;sources.push(source('WORK',ticketId,'Hồ sơ xử lý nội bộ',null,r?.version));}
  if(ticketId&&input.include_investigations){const linked=await incidentsForTicket(user,ticketId,database);context.investigations=[];for(const row of linked.items.slice(0,3)){const r=await readIncident(user,row.id,database);context.investigations.push({id:r.id,kind:r.kind,title:safe(r.title,120),status:r.status,root_cause_state:r.root_cause_state,root_cause:safe(r.root_cause,500),workaround:safe(r.workaround,500),permanent_solution:safe(r.permanent_solution,500)});sources.push(source('INVESTIGATION',r.id,r.title,'/incidents?record='+r.id,r.version));}}
  if(input.diagnostic_session_id){const r=await readDiagnostic(user,input.diagnostic_session_id,database);context.diagnostic=diagnosticContextProjection(r);sources.push(source('DIAGNOSTIC',r.id,'Báo cáo chẩn đoán đã lưu','/diagnostics?session='+r.id));}
  if(topic){const rows=await visibleItServices(user,database).where('s.diagnostic_category',topic).select('s.id','s.name','s.status','s.status_note','s.confirmed_at','s.version').orderBy('s.name').orderBy('s.id').limit(3);context.services=rows.map(r=>({id:r.id,name:safe(r.name,100),status:r.status,note:safe(r.status_note,350),confirmed_at:r.confirmed_at,provenance:'MANAGED: manually confirmed; not live monitoring'}));for(const r of rows)sources.push(source('SERVICE_STATUS',r.id,r.name,'/service-status?service='+r.id,r.version));}
  if(/dich vu|cai dat|cap quyen|service request|install/i.test(fold(input.prompt))){const view=await catalogList(user,{search:topic==='SOFTWARE'?'phần mềm':''},database);context.catalog=view.items.slice(0,3).map(r=>({id:r.id,name:safe(r.name,100),description:safe(r.description,350),conditions:safe(r.conditions,350),approval_required:r.approval_required}));for(const r of context.catalog)sources.push(source('CATALOG',r.id,r.name,'/catalog'));}
  if(user.role!=='END_USER'&&(ticketId||topic||/runbook|quy trinh/i.test(fold(input.prompt)))){
    const query=database('runbooks as b').join('runbook_revisions as r',function(){this.on('r.runbook_id','=','b.id').andOn('r.revision','=','b.published_revision');}).where('b.archived',false);
    const terms={NETWORK:['wifi','mạng','network'],SOFTWARE:['LMS','phần mềm','software'],ACCESS:['tài khoản','đăng nhập','account'],SYSTEM:['Windows','hệ thống','system'],HARDWARE:['thiết bị','phần cứng','hardware'],PERIPHERAL:['máy in','printer','ngoại vi']}[topic];
    if(terms)query.where(q=>{for(const term of terms)q.orWhereRaw('CAST(r.definition AS CHAR) LIKE ?',['%'+term+'%']);});
    const rows=await query.select('b.id','b.published_revision','r.definition').orderBy('b.id','desc').limit(3);
    context.runbooks=rows.map(r=>{const d=typeof r.definition==='string'?JSON.parse(r.definition):r.definition;return{id:r.id,revision:r.published_revision,name:safe(d.name,120),applicability:safe(d.applicability,350),steps:(d.steps||[]).slice(0,6).map(s=>({title:safe(s.title,100),instruction:safe(s.instruction,200),kind:s.kind})),provenance:'Published procedure; review before applying, never executed by AI'};});
    for(const r of context.runbooks)sources.push(source('RUNBOOK',r.id,r.name,'/runbooks',r.revision));
  }
}
