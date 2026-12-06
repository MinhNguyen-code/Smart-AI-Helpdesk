import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {promisify} from 'node:util';
import signature from 'cookie-signature';
import request from 'supertest';
import knex from 'knex';
import app from '../../src/app.js';
import config from '../../src/config/index.js';
import {db} from '../../src/db/index.js';
import {DatabaseSessionStore} from '../../src/db/sessionStore.js';
import {createDatabaseConfig} from '../../../knexfile.js';
import * as kb from '../../src/services/knowledgeService.js';
import {knowledgeAction,knowledgeContent,knowledgeFeedback} from '../../src/validators/knowledgeValidator.js';
import {askGroundedCopilot,resetCopilotGuardsForTests} from '../../src/services/copilotService.js';

test('dynamic knowledge on isolated MySQL: publication snapshots, review, privacy and feedback',{skip:process.env.RUN_IMPROVEMENT_INTEGRATION!=='1'},async t=>{
 assert.equal(config.nodeEnv,'test');assert.equal(config.db.name,'smart_it_helpdesk_new_test');assert.equal(config.db.user,'sih_new_test');assert.equal(config.db.port,13307);
 const [[identity]]=await db.raw('SELECT @@datadir AS dir,@@port AS port,CURRENT_USER() AS account');assert.equal(identity.port,13307);assert.equal(identity.account,'sih_new_test@127.0.0.1');assert.equal(path.resolve(identity.dir).toLowerCase(),path.resolve(process.env.ISOLATED_IMPROVEMENT_DATADIR).toLowerCase());assert.ok(path.resolve(identity.dir).toLowerCase().startsWith(path.resolve('work/production-improvements/mysql-').toLowerCase()));
 const migrator=knex(createDatabaseConfig('test','migration'));try{await migrator.migrate.latest();}finally{await migrator.destroy();}
 const tag=randomUUID().slice(0,8),users=[],articles=[],sids=[],tickets=[];let category;
 const store=new DatabaseSessionStore();
 async function actor(role){const[id]=await db('users').insert({role,email:`kb-${randomUUID()}@example.invalid`,full_name:'Knowledge synthetic '+role,is_active:true});users.push(id);return db('users').where({id}).first();}
 const admin=await actor('ADMIN'),agent=await actor('IT_AGENT'),other=await actor('IT_AGENT'),end=await actor('END_USER');
 [category]=await db('knowledge_categories').insert({slug:'test-'+tag,name:'KB synthetic '+tag});
 const content=(extra={})=>knowledgeContent({title:'Wi-Fi '+tag,summary:'Hướng dẫn tổng hợp có nguồn',body:'PUBLIC_V1: kiểm tra nguồn, kết nối và báo mã lỗi cho IT.',category_id:category,audience:'ALL',...extra});
 const edit=(row,extra={})=>knowledgeContent({title:row.title,summary:row.summary,body:row.body,category_id:category,audience:row.audience,version:row.version,...extra},true);
 const current=id=>db('knowledge_articles').where({id}).first();
 const action=async(user,id,type)=>kb.transitionKnowledge(user,id,knowledgeAction({action:type,version:(await current(id)).version,confirmed:true,note:'Đã kiểm tra hướng dẫn tổng hợp.'}));
 async function cookie(user){const sid=randomUUID(),token=randomUUID();sids.push(sid);await promisify(store.set.bind(store))(sid,{cookie:{expires:new Date(Date.now()+120000)},user:{id:user.id,role:user.role},csrfToken:token});return{cookie:`${config.session.name}=${encodeURIComponent('s:'+signature.sign(sid,config.session.secret))}`,token};}
 let id;
 try{
  await t.test('draft cannot be read by END_USER, other agent, retrieval or forged publish',async()=>{
   const result=await kb.saveKnowledge(agent,null,content());id=result.id;articles.push(id);
   await assert.rejects(kb.getKnowledge(end,id),e=>e.statusCode===404);await assert.rejects(kb.editKnowledge(other,id),e=>e.statusCode===404);
   assert.ok(!(await kb.retrieveKnowledge(end,'Wi-Fi '+tag)).some(row=>row.id===id));
   await assert.rejects(action(agent,id,'publish'),e=>e.statusCode===403);
  });
  await t.test('review/publish is admin-only, atomic and stale versions fail',async()=>{
   await action(agent,id,'submit');await assert.rejects(kb.saveKnowledge(agent,id,edit(await current(id))),e=>e.statusCode===409);
   await action(admin,id,'publish');assert.match((await kb.getKnowledge(end,id)).body,/PUBLIC_V1/);
   await assert.rejects(kb.transitionKnowledge(admin,id,{action:'archive',version:1,note:''}),e=>e.statusCode===409);
  });
  await t.test('feedback upsert does not inflate counts and preserves the other answer',async()=>{
   await Promise.all([kb.saveKnowledgeFeedback(end,id,knowledgeFeedback({revision:1,helpful:true})),kb.saveKnowledgeFeedback(end,id,knowledgeFeedback({revision:1,helpful:true}))]);
   await kb.saveKnowledgeFeedback(end,id,knowledgeFeedback({revision:1,resolved:true}));await kb.saveKnowledgeFeedback(end,id,knowledgeFeedback({revision:1,helpful:false}));
   const row=await kb.getKnowledge(end,id);assert.equal(row.feedback.responses,1);assert.equal(row.feedback.helpful_no,1);assert.equal(row.feedback.resolved_yes,1);assert.equal(row.my_feedback.resolved,true);
   await assert.rejects(kb.saveKnowledgeFeedback(end,id,{revision:99,helpful:true}),e=>e.statusCode===409);
  });
  await t.test('editing published article keeps old approved content public; snapshots immutable',async()=>{
   const before=await current(id);await kb.saveKnowledge(agent,id,edit(before,{body:'PRIVATE_DRAFT_V2: internal candidate steps not yet reviewed.'}));
   const publicArticle=await kb.getKnowledge(end,id);assert.match(publicArticle.body,/PUBLIC_V1/);assert.ok(!JSON.stringify(publicArticle).includes('PRIVATE_DRAFT'));
   const history=await kb.knowledgeHistory(agent,id);assert.equal(history.items.length,2);assert.match(history.items[1].body,/PUBLIC_V1/);
   await assert.rejects(kb.knowledgeHistory(end,id),e=>e.statusCode===403);
  });
  await t.test('staff audience and inactive categories never leak through direct read/search/retrieval',async()=>{
   await kb.saveKnowledge(agent,id,edit(await current(id),{audience:'STAFF',body:'STAFF_ONLY content for authorized technicians.'}));await action(agent,id,'submit');await action(admin,id,'publish');
   await assert.rejects(kb.getKnowledge(end,id),e=>e.statusCode===404);assert.ok(!(await kb.listKnowledge(end,{page:1,search:tag})).items.some(row=>row.id===id));assert.ok(!(await kb.retrieveKnowledge(end,tag)).some(row=>row.id===id));assert.match((await kb.getKnowledge(other,id)).body,/STAFF_ONLY/);
   const c=await db('knowledge_categories').where({id:category}).first();await kb.saveKnowledgeCategory(admin,category,{name:c.name,description:'',is_active:false,version:c.version});await assert.rejects(kb.getKnowledge(other,id),e=>e.statusCode===404);
   await kb.saveKnowledgeCategory(admin,category,{name:c.name,description:'',is_active:true,version:c.version+1});
  });
  await t.test('archive invalidates published retrieval before cached AI response reuse',async()=>{
   await kb.saveKnowledge(agent,id,edit(await current(id),{audience:'ALL',body:'PUBLIC_V4: safe reviewed network steps for test.'}));await action(agent,id,'submit');await action(admin,id,'publish');resetCopilotGuardsForTests();
   const deps={geminiClient:async()=>({answer:null,reason:'unavailable'}),triageSimulator:async()=>({})};
   const first=await askGroundedCopilot(end,{prompt:'Wi-Fi '+tag,locale:'vi'},deps);assert.ok(first.knowledge_ids.some(value=>value.startsWith('KB-'+id+':')));
   await action(admin,id,'archive');const second=await askGroundedCopilot(end,{prompt:'Wi-Fi '+tag,locale:'vi'},deps);assert.ok(!second.knowledge_ids.some(value=>value.startsWith('KB-'+id+':')));await assert.rejects(kb.getKnowledge(end,id),e=>e.statusCode===404);
  });
  await t.test('concurrent saves retain exactly one new revision and reject the stale writer',async()=>{
   const created=await kb.saveKnowledge(agent,null,content({title:'Concurrent '+tag}));articles.push(created.id);const row=await current(created.id);
   const results=await Promise.allSettled([kb.saveKnowledge(agent,created.id,edit(row,{body:'Revision A: safe synthetic steps under test.'})),kb.saveKnowledge(agent,created.id,edit(row,{body:'Revision B: safe synthetic steps under test.'}))]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal((await db('knowledge_revisions').where('article_id',created.id)).length,2);
  });
  await t.test('from-ticket draft excludes internal notes and rechecks a downgraded actor scope',async()=>{
   const[ticketId]=await db('tickets').insert({ticket_code:randomUUID().replaceAll('-',''),title:'Resolved synthetic '+tag,description:'Private reporter detail',status:'RESOLVED',reporter_id:end.id,assignee_id:other.id});tickets.push(ticketId);
   await db('ticket_comments').insert([{ticket_id:ticketId,author_id:other.id,visibility:'public',message:'PUBLIC resolution: checked connection.'},{ticket_id:ticketId,author_id:other.id,visibility:'internal',message:'INTERNAL_SECRET not for article'}]);
   const draft=await kb.sourceTicketKnowledge(admin,ticketId);assert.match(draft.body,/PUBLIC resolution/);assert.ok(!JSON.stringify(draft).includes('INTERNAL_SECRET'));assert.ok(!JSON.stringify(draft).includes('Private reporter detail'));
   await assert.rejects(kb.saveKnowledge({...agent,role:'ADMIN'},null,content({source_ticket_id:ticketId})),e=>e.statusCode===404);
   await assert.rejects(kb.sourceTicketKnowledge(agent,ticketId),e=>e.statusCode===404);
  });
  await t.test('HTTP enforces CSRF, current role, publication scope and public projections',async()=>{
   const a=await cookie(agent),u=await cookie(end);
   assert.equal((await request(app).post('/api/v1/knowledge').set('Cookie',a.cookie).send(content())).status,403);
   assert.equal((await request(app).post('/api/v1/knowledge').set('Cookie',u.cookie).set('Origin',config.clientUrl).set('X-CSRF-Token',u.token).send(content())).status,403);
   assert.equal((await request(app).get(`/api/v1/knowledge/${id}`).set('Cookie',u.cookie)).status,404);
   assert.equal((await request(app).get('/api/v1/knowledge/manage').set('Cookie',u.cookie)).status,403);
   await db('users').where('id',agent.id).update({role:'END_USER'});assert.equal((await request(app).get('/api/v1/knowledge/manage').set('Cookie',a.cookie)).status,403);
  });
 }finally{
  if(articles.length){await db('knowledge_articles').whereIn('id',articles).update({published_revision:null});await db('knowledge_feedback').whereIn('article_id',articles).delete();await db('knowledge_events').whereIn('article_id',articles).delete();await db('knowledge_revisions').whereIn('article_id',articles).delete();await db('knowledge_articles').whereIn('id',articles).delete();await db('audit_logs').where({entity_type:'knowledge_article'}).whereIn('entity_id',articles.map(String)).delete();}
  await db('audit_logs').where({entity_type:'knowledge_category',entity_id:String(category)}).delete();if(category)await db('knowledge_categories').where('id',category).delete();
  for(const ticket of tickets){await db('ticket_comments').where('ticket_id',ticket).delete();await db('tickets').where('id',ticket).delete();}
  if(sids.length)await db('sessions').whereIn('session_id',sids).delete();if(users.length)await db('users').whereIn('id',users).delete();await db.destroy();
 }
});
