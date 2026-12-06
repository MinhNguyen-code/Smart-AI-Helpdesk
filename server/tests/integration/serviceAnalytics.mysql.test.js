import test from 'node:test';import assert from 'node:assert/strict';import path from 'node:path';import {randomUUID} from 'node:crypto';import knex from 'knex';
import {db} from '../../src/db/index.js';import config from '../../src/config/index.js';import {createDatabaseConfig} from '../../../knexfile.js';import {getAnalyticsServiceSignals,getAnalyticsSummary,getAnalyticsReport} from '../../src/services/analyticsService.js';
test('service analytics uses documented UTC cohorts and labels repeat reports as a signal',{skip:process.env.RUN_IMPROVEMENT_INTEGRATION!=='1'},async()=>{
  assert.equal(config.nodeEnv,'test');assert.equal(config.db.port,13307);assert.equal(config.db.name,'smart_it_helpdesk_new_test');const[[identity]]=await db.raw('SELECT @@datadir AS dir,@@port AS port,CURRENT_USER() AS account');assert.equal(identity.port,13307);assert.equal(identity.account,'sih_new_test@127.0.0.1');assert.equal(path.resolve(identity.dir).toLowerCase(),path.resolve(process.env.ISOLATED_IMPROVEMENT_DATADIR).toLowerCase());assert.ok(path.resolve(identity.dir).toLowerCase().startsWith(path.resolve('work/production-improvements/mysql-').toLowerCase()));
  const migrator=knex(createDatabaseConfig('test','migration'));try{await migrator.migrate.latest();}finally{await migrator.destroy();}
  const users=[],ticketIds=[],historyIds=[],diagnosticIds=[],revisionRows=[],categoryIds=[],unitIds=[];let articleId;
  async function actor(role){const[id]=await db('users').insert({role,email:`service-analytics-${randomUUID()}@example.invalid`,full_name:'Service analytics fixture',is_active:true});users.push(id);return{id,role};}
  const admin=await actor('ADMIN'),end=await actor('END_USER'),agent=await actor('IT_AGENT');
  const makeTicket=async({kind='SERVICE_REQUEST',status='OPEN',date='2001-01-15',category_id=null,owner_unit_id=null,assignee_id=null,approval_status='NOT_REQUIRED',resolved_at=null}={})=>{const stamp=new Date(`${date}T12:00:00Z`),[id]=await db('tickets').insert({ticket_code:randomUUID().replaceAll('-',''),reporter_id:end.id,assignee_id,owner_unit_id,category_id,title:'Analytics cohort fixture',description:'Synthetic metric source',priority:'P3',status,ticket_kind:kind,approval_status,created_at:stamp,updated_at:stamp,resolved_at});ticketIds.push(id);return id;};
  try{
    const [category]=await db('categories').insert({name:'Analytics category '+randomUUID().slice(0,8),is_active:true});categoryIds.push(category);
    const [unit]=await db('support_units').insert({code:'SA_'+randomUUID().slice(0,8),name:'Analytics unit fixture',is_active:true});unitIds.push(unit);
    const currentA=await makeTicket({kind:'INCIDENT',status:'RESOLVED',date:'2001-01-15',category_id:category,owner_unit_id:unit}),currentB=await makeTicket({kind:'INCIDENT',status:'RESOLVED',date:'2001-01-15',category_id:category,owner_unit_id:unit});
    await makeTicket({kind:'INCIDENT',status:'RESOLVED',date:'2001-01-14',category_id:category,owner_unit_id:unit});
    for(const ticket_id of [currentA,currentA,currentB]){const[id]=await db('ticket_history').insert({ticket_id,actor_id:agent.id,event_type:'REOPENED',old_value:'RESOLVED',new_value:'IN_PROGRESS',created_at:new Date('2001-01-15T12:00:00Z')});historyIds.push(id);}
    const csatTicket=await makeTicket({status:'RESOLVED',date:'2001-01-15',resolved_at:new Date('2001-01-15T13:00:00Z')});
    await db('ticket_csat').insert({ticket_id:csatTicket,user_id:end.id,rating:4,resolution_confirmed:true,comment:'Synthetic',version:1,last_request_id:randomUUID(),payload_hash:'b'.repeat(64)});
    const open=await makeTicket({status:'OPEN',owner_unit_id:unit,approval_status:'PENDING'}),waiting=await makeTicket({status:'PENDING_USER',owner_unit_id:unit,assignee_id:agent.id});
    for(const outcome of ['RESOLVED','UNRESOLVED','NOT_TRIED']){const id=randomUUID().replaceAll('-','');diagnosticIds.push(id);await db('diagnostic_sessions').insert({id,user_id:end.id,category:'NETWORK',rule_version:'analytics-fixture',symptoms:'Synthetic',answers:'[]',evidence:'[]',outcome,report:'Synthetic report',payload_hash:'c'.repeat(64),created_at:new Date('2001-01-15T12:00:00Z')});}
    const [kbCategory]=await db('knowledge_categories').insert({slug:'service-analytics-'+randomUUID().slice(0,8),name:'Analytics fixture',is_active:true});categoryIds.push({knowledge:kbCategory});
    const [kb]=await db('knowledge_articles').insert({title:'Analytics fixture guide',summary:'Synthetic',body:'Synthetic source',category_id:kbCategory,audience:'ALL',status:'DRAFT',version:1,current_revision:1,created_by:admin.id,updated_by:admin.id});articleId=kb;
    await db('knowledge_revisions').insert({article_id:kb,revision:1,title:'Analytics fixture guide',summary:'Synthetic',body:'Synthetic source',category_id:kbCategory,audience:'ALL',changed_by:admin.id});revisionRows.push({article_id:kb,revision:1});
    await db('knowledge_usage').insert([{article_id:kb,revision:1,user_id:end.id,action:'DIAGNOSTIC',day:'2001-01-15'},{article_id:kb,revision:1,user_id:agent.id,action:'TICKET',day:'2001-01-15'}]);
    const range={start:'2001-01-15',endExclusive:'2001-01-16'},before=await getAnalyticsServiceSignals(admin,range,db),summary=await getAnalyticsSummary(range,db);
    assert.equal(before.selfService.percent,50);assert.equal(before.selfService.resolved,1);assert.equal(before.selfService.unresolved,1);assert.equal(before.selfService.notTried,1);
    assert.equal(before.knowledgeReuse.reuses,2);assert.equal(before.knowledgeReuse.articles,1);
    assert.equal(before.csat.responses,1);assert.equal(before.csat.eligible,1);assert.equal(before.csat.averageRating,4);
    assert.equal(before.reopened.tickets,2);assert.equal(before.reopened.events,3);
    assert.equal(before.incidentRecurrence.groupCount,1);assert.equal(before.incidentRecurrence.reportedGroups[0].previous_reports,1);assert.equal(before.incidentRecurrence.reportedGroups[0].current_reports,2);assert.match(before.incidentRecurrence.limitation,/does not verify/i);
    assert.ok(before.workload.openTickets>=2);assert.ok(before.workload.teams.some(team=>team.unitId===unit&&team.openTickets===2&&team.pendingServiceApproval===1&&team.waitingForUser===1));
    const report=await getAnalyticsReport(admin,range,db);assert.equal(report.serviceMetrics.mttr.incidentSeconds,summary.incidentMttrSeconds);assert.ok(report.serviceMetrics.sla.formula);assert.equal(report.serviceMetrics.workload.openTickets,before.workload.openTickets);assert.equal(await db('tickets').whereIn('id',[open,waiting]).count('* as n').first().then(r=>Number(r.n)),2);
  }finally{
    if(diagnosticIds.length)await db('diagnostic_sessions').whereIn('id',diagnosticIds).delete();
    if(ticketIds.length){await db('ticket_csat').whereIn('ticket_id',ticketIds).delete();await db('ticket_history').whereIn('ticket_id',ticketIds).delete();await db('tickets').whereIn('id',ticketIds).delete();}
    if(articleId){await db('knowledge_usage').where({article_id:articleId}).delete();await db('knowledge_revisions').where({article_id:articleId}).delete();await db('knowledge_articles').where({id:articleId}).delete();}
    for(const row of revisionRows)await db('knowledge_revisions').where(row).delete();for(const id of unitIds)await db('support_units').where({id}).delete();for(const item of categoryIds){const id=typeof item==='object'?item.knowledge:item;await db('knowledge_categories').where({id}).delete();if(typeof item!=='object')await db('categories').where({id}).delete();}
    if(users.length)await db('users').whereIn('id',users).delete();await db.destroy();
  }
});
