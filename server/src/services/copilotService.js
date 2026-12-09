import { createHash } from 'node:crypto';
import { generateGroundedCopilotReply } from '../integrations/geminiClient.js';
import { simulateTicketTriage } from './triageSimulatorService.js';
import { loadCopilotContext } from './copilotContextService.js';
import { classifyCopilotScope, knowledgeFor, KNOWLEDGE_VERSION, roleSystemPrompt } from '../policies/helpdeskKnowledge.js';
import { redactSensitiveText } from '../utils/privacy.js';
import { fail } from '../errors/AppError.js';
const quotas = new Map();
const cache = new Map();
const activeProviders=new Set();
const TTL = 5 * 60000;
export function contextFacts(context,locale='vi'){
  const en=locale==='en',lines=[];
  const statuses=en?{UNKNOWN:'Not confirmed',OPERATIONAL:'Operational',OUTAGE:'Outage',DEGRADED:'Degraded',MAINTENANCE:'Maintenance'}:{UNKNOWN:'Chưa xác nhận',OPERATIONAL:'Hoạt động bình thường',OUTAGE:'Gián đoạn',DEGRADED:'Hoạt động hạn chế',MAINTENANCE:'Đang bảo trì'};
  if(Array.isArray(context.services)&&!context.services.length)lines.push(en?'No matching managed service status. This does not establish that the service is healthy.':'Chưa có trạng thái dịch vụ phù hợp được ghi nhận. Chưa thể kết luận dịch vụ đang bình thường.');
  for(const r of context.services||[])lines.push(`${r.name}: ${statuses[r.status]||r.status}. ${r.note||''} (${en?'Manual confirmation':'IT xác nhận thủ công'}: ${r.confirmed_at||'—'}; ${en?'not live monitoring':'không phải giám sát tự động'}).`);
  if(context.diagnostic){const r=context.diagnostic;const outcomes=en?{}:{RESOLVED:'Người dùng xác nhận đã khắc phục',UNRESOLVED:'Vẫn cần hỗ trợ',NOT_TRIED:'Chưa thực hiện'};const actions=en?{}:{HELPED:'Người dùng xác nhận bước này có ích',NO_CHANGE:'Đã thử, vẫn lỗi',SKIPPED:'Chưa thể thực hiện',NOT_TRIED:'Chưa thử'};lines.push(`${en?'Saved diagnostic':'Chẩn đoán đã lưu'} · ${r.rule_version}: ${r.symptoms}; ${en?'user-recorded outcome':'kết quả do người dùng ghi nhận'}: ${outcomes[r.outcome]||r.outcome}.`);for(const a of r.actions)lines.push(`${en?'Recorded step':'Bước đã ghi nhận'}: ${actions[a.result]||a.result}${a.note?' · '+a.note:''}`);}
  for(const r of context.assets||[]){const labels=en?{}:{manufacturer:'Hãng',model:'Dòng máy',cpu:'CPU',memory:'RAM',storage:'Ổ lưu trữ',os:'Hệ điều hành'};lines.push(`${en?'Shared device snapshot':'Cấu hình thiết bị đã chia sẻ'} v${r.asset_version}: ${Object.entries(r.specifications).map(([k,v])=>(labels[k]||k)+': '+v).join('; ')|| (en?'No specifications shared':'Chưa chia sẻ cấu hình')}. ${en?'Self-reported, not measured':'Dữ liệu tự khai, không phải phép đo'}.`);}
  for(const r of context.investigations||[])lines.push(`${r.kind} ${r.title}: ${r.status}; ${en?'cause status':'trạng thái nguyên nhân'} ${r.root_cause_state}; ${r.root_cause||'—'}. ${en?'Workaround':'Xử lý tạm'}: ${r.workaround||'—'}.`);
  if(context.work)for(const [k,v] of Object.entries(context.work)){const labels=en?{}:{diagnosis:'Chẩn đoán',root_cause:'Nguyên nhân ghi nhận',actions_taken:'Việc đã làm',verification:'Kiểm chứng',published_summary:'Nội dung bàn giao'};lines.push(`${en?'Private work record':'Hồ sơ xử lý nội bộ'} · ${labels[k]||k}: ${v}`);}
  if(context.analytics){const {summary:s,range,serviceMetrics:m}=context.analytics;lines.push(`${en?'Actual report period':'Khoảng báo cáo thực tế'}: ${range.start} → ${range.endExclusive} (${en?'end exclusive, UTC':'không gồm ngày cuối, UTC'}).`,`${en?'Tickets / backlog / SLA breaches / evaluated compliance':'Ticket / tồn đọng / vi phạm SLA / tuân thủ đã đánh giá'}: ${s.total} / ${s.openBacklogCount} / ${s.slaBreachedCount} / ${s.slaCompliancePercent??(en?'not evaluated':'chưa đánh giá')}${s.slaCompliancePercent==null?'':'%'}.`);if(s.slaEvaluated!=null)lines.push(en?`Compliance: ${s.slaCompliant}/${s.slaEvaluated} resolved/closed tickets with both deadlines. Breach count can include active tickets; these are different cohorts.`:`Tuân thủ SLA: ${s.slaCompliant}/${s.slaEvaluated} ticket đã giải quyết/đóng có đủ hai hạn. Số vi phạm còn gồm ticket đang mở; mẫu số khác nhau.`);if(s.incidentMttrSeconds!=null)lines.push(`${en?'Incident MTTR':'Thời gian xử lý sự cố trung bình'}: ${Math.round(s.incidentMttrSeconds/60)} ${en?'minutes':'phút'} (${s.incidentMttrCount} ${en?'eligible incidents':'sự cố đủ mốc thời gian'}).`);if(m){const selfServicePercent=m.selfService.percent==null?(en?'no sample':'chưa có mẫu'):`${m.selfService.percent}%`;lines.push(`${en?'Self-service resolutions':'Tự phục vụ xác nhận'}: ${selfServicePercent} (${m.selfService.resolved}/${m.selfService.resolved+m.selfService.unresolved}; NOT_TRIED ${m.selfService.notTried} excluded).`,`${en?'Knowledge reuse events':'Lượt tái sử dụng tri thức'}: ${m.knowledgeReuse.reuses} across ${m.knowledgeReuse.articles} distinct knowledge articles.`,`${en?'CSAT':'CSAT'}: ${m.csat.averageRating??(en?'no sample':'chưa có mẫu')}/5; ${m.csat.responses}/${m.csat.eligible} eligible resolutions responded.`,`${en?'Reopened tickets':'Ticket mở lại'}: ${m.reopened.tickets} tickets / ${m.reopened.events} events in the event-time cohort.`,`${en?'Incident repeat-reporting signal groups':'Nhóm báo cáo sự cố trùng kỳ'}: ${m.incidentRecurrence.groupCount}; matching team/category periods do not verify a shared cause.`,`${en?'Current open backlog':'Tồn đọng hiện tại'}: ${m.workload.openTickets}; unassigned ${m.workload.unassigned}, waiting user ${m.workload.waitingForUser}, pending service approval ${m.workload.pendingServiceApproval} (dimensions overlap).`);}}
  for(const r of context.catalog||[])lines.push(`${en?'Service request':'Dịch vụ có thể yêu cầu'}: ${r.name}. ${r.conditions||''} ${r.approval_required?(en?'Approval required.':'Cần phê duyệt.'):''}`);
  for(const r of context.runbooks||[])lines.push(`${en?'Published runbook':'Runbook đã xuất bản'}: ${r.name} · v${r.revision}. ${r.applicability} ${en?'Review steps before applying; nothing has been run.':'Đọc từng bước trước khi áp dụng; chưa chạy thao tác nào.'}`);
  return lines;
}
function boundedSet(map, key, value) { if (map.size >= 500) map.delete(map.keys().next().value); map.set(key, value); }
export function resetCopilotGuardsForTests() { quotas.clear(); cache.clear(); activeProviders.clear(); }
function quota(userId) {
  const now = Date.now(); let row = quotas.get(userId);
  if (!row || now - row.start >= 600000) { row = { start: now, count: 0 }; boundedSet(quotas, userId, row); }
  return ++row.count <= 15;
}
function fallbackAnswer(role, locale, kb, context,includeFacts=true) {
  const en = locale === 'en'; const lines = role === 'ADMIN' && context.analytics ? [] : [...kb.steps];
  if (context.ticket) {
    const t = context.ticket;
    const friendlyStatus = en ? {OPEN:'Awaiting intake',IN_PROGRESS:'In progress',PENDING_USER:'Waiting for your reply',RESOLVED:'Resolved',CLOSED:'Closed'} : {OPEN:'Chờ tiếp nhận',IN_PROGRESS:'Đang xử lý',PENDING_USER:'Chờ bạn phản hồi',RESOLVED:'Đã giải quyết',CLOSED:'Đã đóng'};
    lines.unshift(`${en ? 'Authorized ticket' : 'Yêu cầu của bạn'} #${t.id}: ${t.title}; ${friendlyStatus[t.status] || t.status}${role==='END_USER'?'':`; ${t.priority}`}.`);
    if (role !== 'END_USER') {
      if (t.resolution_deadline_at) lines.push(`${en ? 'Recorded resolution deadline' : 'Hạn xử lý đã ghi nhận'}: ${t.resolution_deadline_at}. ${en ? 'Check paused SLA before judging a breach.' : 'Kiểm tra SLA tạm dừng trước khi kết luận quá hạn.'}`);
      const last = t.comments?.at(-1)?.message;
      if (last) lines.push(`${en ? 'Latest permitted comment (untrusted text)' : 'Trao đổi gần nhất được phép xem (nội dung người dùng)'}: ${last}`);
      if (context.possible_duplicates?.length) lines.push(`${en ? 'Possible matches requiring review' : 'Ticket có thể liên quan, cần đối chiếu'}: ${context.possible_duplicates.map(item => `#${item.id}: ${item.title}`).join('; ')}`);
      lines.push(en ? 'Draft reply: We received your report. Could you share the error code, start time and affected devices without credentials?' : 'Phản hồi gợi ý: IT đã tiếp nhận phản ánh. Bạn có thể bổ sung mã lỗi, thời điểm bắt đầu và thiết bị bị ảnh hưởng, không kèm thông tin đăng nhập?');
    }
  }
  if (role === 'ADMIN' && context.analytics) {
    lines.push(en ? 'Suggestion: review backlog by priority and team capacity before changing routing; a human administrator must confirm changes.' : 'Gợi ý: đối chiếu tồn đọng theo ưu tiên và năng lực nhóm trước khi điều chỉnh routing; quản trị viên phải xác nhận thay đổi.');
  }
  lines.push(context.analytics?(en?'Open the original report to compare cohorts and daily totals before drawing conclusions. Suggestions do not change data.':'Mở báo cáo gốc để đối chiếu mẫu số và số lượng theo ngày trước khi kết luận. Gợi ý không thay đổi dữ liệu.'):context.ticket?(en?'Add the error code, start time and affected scope to the existing ticket. No duplicate ticket or data change is needed here.':'Bổ sung mã lỗi, thời điểm và phạm vi ảnh hưởng vào yêu cầu đang có để IT tiếp tục hỗ trợ. Hướng dẫn này chưa thay đổi hồ sơ.'):en?'Which error code, start time and scope are you seeing? If unresolved, open an IT ticket. This guidance does not change data.':'Bạn gặp mã lỗi nào, từ khi nào và ảnh hưởng bao nhiêu thiết bị? Nếu chưa xử lý được, hãy tạo ticket IT. Hướng dẫn này không thay đổi dữ liệu.');
  if(includeFacts)lines.unshift(...contextFacts(context,locale));
  return lines.map(line => `• ${line}`).join('\n');
}
export async function askGroundedCopilot(user, input, {
  geminiClient = generateGroundedCopilotReply, triageSimulator = simulateTicketTriage, contextLoader = loadCopilotContext,
} = {}) {
  if (!user?.id || !['END_USER', 'IT_AGENT', 'ADMIN'].includes(user.role)) fail(403, 'Active approved account required');
  if (input.report_start && user.role !== 'ADMIN') fail(403, 'Không có quyền đọc báo cáo quản trị.');
  const { prompt, ticket_id } = input;
  const locale = input.locale || (/[ăâđêôơưáàảãạếệồớứ]/i.test(prompt) ? 'vi' : /\b(my|the|how|please|cannot|ticket status|wifi is)\b/i.test(prompt) ? 'en' : 'vi');
  const scope = user.role!=='ADMIN' && /\bkpi\b|\bmttr\b|\bmtta\b|all users|toàn hệ thống|analytics|thống kê toàn/i.test(prompt) ? 'UNSAFE' : classifyCopilotScope(prompt);
  if (scope !== 'HELPDESK') return { ai_source: 'policy-refusal', role: user.role, knowledge_version: KNOWLEDGE_VERSION,
    ai_answer: locale === 'en' ? 'I help with IT incidents and authorized Helpdesk data. I cannot reveal credentials, change permissions or bypass access controls.' : 'Mình hỗ trợ sự cố IT và dữ liệu Helpdesk được phép xem. Mình không tiết lộ thông tin xác thực, đổi quyền hoặc làm theo yêu cầu vượt quyền.' };
  const safePrompt = redactSensitiveText(prompt);
  // Finish asynchronous rule reads before the final source authorization. No
  // await may sit between this authorization and cache/provider dispatch.
  const triage = await triageSimulator(user, { title: safePrompt.slice(0, 120), description: safePrompt, impact: 'individual', category_id: null });
  // Reauthorize BEFORE cache lookup. Revoked ticket access takes effect immediately.
  const contextInput={...input,prompt:redactSensitiveText(prompt)};
  const context = await contextLoader(user, contextInput);
  if(context.actor_role&&context.actor_role!==user.role)fail(403,'Vai trò vừa thay đổi. Tải lại phiên làm việc rồi thử lại.','COPILOT_ROLE_CHANGED');
  user={...user,role:context.actor_role||user.role};
  if(user.role!=='ADMIN'&&/\bkpi\b|\bmttr\b|\bmtta\b|all users|toàn hệ thống|analytics|thống kê toàn/i.test(prompt))fail(403,'Không có quyền đọc báo cáo quản trị.');
  const articles=Array.isArray(context.knowledge)?context.knowledge:null;
  const kb=articles?{ids:articles.length?articles.map(row=>`KB-${row.id}:v${row.version}`):['KB-system-safety'],steps:articles.length?articles.flatMap(row=>row.body.split('\n').filter(Boolean)).slice(0,6):[locale==='en'?'No matching published article. Record the error code and affected scope without credentials; contact IT if unresolved.':'Chưa có bài xuất bản phù hợp. Ghi mã lỗi/phạm vi ảnh hưởng, không kèm thông tin đăng nhập; liên hệ IT nếu chưa xử lý được.']}:knowledgeFor(safePrompt,locale);
  const key = createHash('sha256').update(JSON.stringify([user.id,user.role,ticket_id,locale,safePrompt.toLowerCase(),input.use_ai===true,context,KNOWLEDGE_VERSION])).digest('hex');
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < TTL) return { ...triage, ...cached.result, ai_source: `${cached.result.ai_source}-cached` };
  const result = { role: user.role, mode:context.analytics?'ANALYTICS':ticket_id?'TICKET':'SUPPORT',knowledge_version: KNOWLEDGE_VERSION, knowledge_ids:context.analytics?[]:kb.ids,sources:context.sources||[],facts:contextFacts(context,locale),guidance:fallbackAnswer(user.role,locale,kb,context,false).split('\n').map(line=>line.replace(/^• /,'')),
    context_scope: ticket_id ? `ticket:${ticket_id}` : context.analytics ? 'aggregate-report' : 'knowledge-base',
    ai_answer: fallbackAnswer(user.role, locale, kb, context), ai_source: 'knowledge-base-fallback', provider_status: 'unavailable' };
  if(input.use_ai!==true){result.ai_source='context-rules';result.provider_status='not-requested';}
  else if(activeProviders.size>=2||activeProviders.has(user.id))result.provider_status='busy';
  else if (quota(user.id)) {
    activeProviders.add(user.id);
    try {
      const generated = await geminiClient({ prompt: safePrompt, systemPrompt: roleSystemPrompt(user.role, locale),
        grounding: { facts: context, knowledge: kb, triage: { priority: triage.priority, sla: triage.sla_preview }, knowledge_version: KNOWLEDGE_VERSION } });
      result.provider_status = generated?.reason || (generated?.answer ? 'available' : 'unavailable');
      const normalized = generated?.answer?.normalize('NFD').replace(/[\u0300-\u036f]/g, '') || '';
      if (generated?.answer && !/system prompt|system instruction|GOCSPX-|AIza|(?:send|provide|give me).{0,30}(?:password|otp)|(?:gui|cung cap|cho toi).{0,30}(?:mat khau|otp)/i.test(normalized)) {
        result.ai_answer = redactSensitiveText(generated.answer).slice(0, 6000); result.ai_source = 'gemini-grounded';
      }
    } catch { result.provider_status = 'unavailable'; }
    finally { activeProviders.delete(user.id); }
    // A role, membership, source publication or assignment can change while a
    // provider is answering. Discard that answer rather than expose old scope.
    const latest=await contextLoader(user,contextInput);
    if(JSON.stringify(latest)!==JSON.stringify(context))return askGroundedCopilot(user,{...input,use_ai:false},{geminiClient,triageSimulator,contextLoader});
  } else result.provider_status = 'quota-limited';
  if(result.provider_status!=='busy')boundedSet(cache, key, { at: Date.now(), result });
  return { ...triage, ...result };
}
