import { getTicketDetailForUser, findSimilarTicketsForUser } from './ticketService.js';
import { getAnalyticsSummary, getAnalyticsDaily, getAnalyticsCategories, getAnalyticsServiceSignals, assembleServiceAnalytics } from './analyticsService.js';
import { resolveDateRange } from '../utils/dateRange.js';
import { redactSensitiveText } from '../utils/privacy.js';
import {retrieveKnowledge} from './knowledgeService.js';
import {db} from '../db/index.js';
import {fail} from '../errors/AppError.js';
import {addProjectContext,contextSource,metricIntent,knowledgeSearchPrompt,knowledgeMatchesTopic} from './projectContextService.js';
import {findAuthorizedTicketById} from '../repositories/ticketRepository.js';
const safe = (value, max = 1200) => redactSensitiveText(String(value || '')).slice(0, max);
export async function copilotContextOptions(user,query={},database=db){
  if(Object.keys(query).some(k=>k!=='ticket_id')||(query.ticket_id!==undefined&&!/^[1-9]\d{0,9}$/.test(String(query.ticket_id))))fail(400,'Bộ lọc ngữ cảnh không hợp lệ.');
  const ticketId=query.ticket_id?Number(query.ticket_id):null;
  if(ticketId&&!await findAuthorizedTicketById(ticketId,user,database))fail(404,'Không tìm thấy ticket.');
  const items=await database('diagnostic_sessions').where(scope=>{scope.where('user_id',user.id);if(ticketId)scope.orWhere('ticket_id',ticketId);}).select('id','category','outcome','created_at','ticket_id').orderBy('created_at','desc').orderBy('id','desc').limit(10);
  return{items};
}
// Explicit provider projection: no identities, attachment paths or email fields.
export async function loadCopilotContext(sessionUser, input={}, database=db) {
  const user=await database('users').where({id:sessionUser.id,is_active:true}).select('id','role').first();
  if(!user||!['END_USER','IT_AGENT','ADMIN'].includes(user.role))fail(401,'Tài khoản không hoạt động.');
  const {ticket_id:ticketId,prompt}=input;
  const context = {actor_role:user.role,sources:[]};
  context.knowledge = user.role==='ADMIN'&&metricIntent(prompt)?[]:(await retrieveKnowledge(user,knowledgeSearchPrompt(prompt),database)).filter(r=>knowledgeMatchesTopic(r,prompt)).slice(0,3).map(r=>({id:r.id,version:r.version,title:safe(r.title,100),body:safe(r.body,850)}));
  for(const r of context.knowledge)context.sources.push(contextSource('KNOWLEDGE',r.id,r.title,'/guides?article='+r.id,r.version));
  if (ticketId) {
    const t = await getTicketDetailForUser(user, ticketId, database);
    context.ticket = { id: t.id, title: safe(t.title, 150), description: safe(t.description), status: t.status, priority: t.priority,
      response_deadline_at: t.response_deadline_at, resolution_deadline_at: t.resolution_deadline_at,
      comments: (t.comments || []).filter(item=>item.visibility!=='internal'||input.include_work).slice(-5).map(item => ({ message: safe(item.message, 400), created_at: item.created_at })) };
    context.sources.push(contextSource('TICKET',t.id,t.title,null,t.version));
    if (user.role !== 'END_USER') {
      const similar = await findSimilarTicketsForUser(user, t.title, database);
      context.possible_duplicates = (Array.isArray(similar) ? similar : similar?.tickets || []).slice(0, 3)
        .filter(item => item.id !== t.id).map(item => ({ id: item.id, title: safe(item.title, 150), status: item.status }));
    }
  }
  await addProjectContext(context,user,input,database);
  if (user.role === 'ADMIN' && metricIntent(prompt)) {
    const range = resolveDateRange({ startDate:input.report_start, endDate:input.report_end });
    const [summary, daily, categories,serviceSignals] = await Promise.all([getAnalyticsSummary(range, database), getAnalyticsDaily(range, database), getAnalyticsCategories(range, database),getAnalyticsServiceSignals(user,range,database)]);
    context.analytics = { range, summary, serviceMetrics:assembleServiceAnalytics(summary,serviceSignals), daily:daily.slice(-14), categories: categories.slice(0,5).map(item => ({ ...item, name: safe(item.name, 80) })),provenance:'Actual UTC ticket cohort; daily last14/categories first5; recurrence is a grouped reporting signal, not a shared-cause finding.' };
    context.sources.push(contextSource('ANALYTICS','current','Số liệu Helpdesk thực tế','/dashboard'));
  }
  if(JSON.stringify(context).length>24000)fail(413,'Ngữ cảnh quá lớn. Bỏ bớt nguồn đã chọn và thử lại.','COPILOT_CONTEXT_LIMIT');
  const latestActor=await database('users').where({id:user.id,is_active:true}).select('role').first();
  if(!latestActor)fail(401,'Tài khoản không hoạt động.');
  if(latestActor.role!==user.role)fail(403,'Vai trò vừa thay đổi. Tải lại phiên làm việc.','COPILOT_ROLE_CHANGED');
  return context;
}
