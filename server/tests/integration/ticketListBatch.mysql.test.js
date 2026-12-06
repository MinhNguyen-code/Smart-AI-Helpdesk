import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {db} from '../../src/db/index.js';
import config from '../../src/config/index.js';
import {listTicketsForUser} from '../../src/services/ticketService.js';
import {presentRouting,routingPresentationContext} from '../../src/services/routingService.js';
test('ticket list keeps query budget constant and scoped routing hints current',{skip:process.env.RUN_IMPROVEMENT_INTEGRATION!=='1'},async()=>{
  assert.equal(config.nodeEnv,'test');assert.equal(config.db.port,13307);assert.equal(config.db.name,'smart_it_helpdesk_new_test');const[[identity]]=await db.raw('SELECT @@datadir AS dir,@@port AS port,CURRENT_USER() AS account');assert.equal(identity.port,13307);assert.equal(identity.account,'sih_new_test@127.0.0.1');assert.equal(path.resolve(identity.dir).toLowerCase(),path.resolve(process.env.ISOLATED_IMPROVEMENT_DATADIR).toLowerCase());assert.ok(path.resolve(identity.dir).toLowerCase().startsWith(path.resolve('work/production-improvements/mysql-').toLowerCase()));
  const old=process.env.TICKET_ROUTING_ENABLED;process.env.TICKET_ROUTING_ENABLED='true';const users=[],tickets=[],tag='LIST-'+randomUUID().slice(0,8);let unit;
  async function actor(role){const[id]=await db('users').insert({role,email:`${tag}-${randomUUID()}@example.invalid`,full_name:'Synthetic list '+role,is_active:true});users.push(id);return{id,role};}
  try{
    const admin=await actor('ADMIN'),a=await actor('IT_AGENT'),b=await actor('IT_AGENT'),end=await actor('END_USER'),outsider=await actor('IT_AGENT');
    [unit]=await db('support_units').insert({code:tag,name:tag,is_active:true});await db('support_unit_memberships').insert([a,b].map(actor=>({unit_id:unit,user_id:actor.id,is_available:true})));
    async function add(start,count){for(let i=start;i<start+count;i++){const[id]=await db('tickets').insert({ticket_code:randomUUID().replaceAll('-',''),title:tag+' routed '+i,description:'Synthetic list budget and permissions',reporter_id:i%7===0?a.id:i%5===0?b.id:end.id,owner_unit_id:unit,routing_status:'ASSIGNED',status:'OPEN',routing_evidence:JSON.stringify({reason:'PRIVATE_ROUTING_REASON'})});tickets.push(id);}}
    const options={page:1,scope:'all',sort:'newest',search:tag};
    async function measured(user){let queries=0;const count=()=>queries++;db.on('query',count);try{return{data:await listTicketsForUser(user,options,{},db),queries};}finally{db.off('query',count);}}
    await add(0,6);const small=await measured(a);await add(6,24);const full=await measured(a);assert.equal(full.data.items.length,30);assert.ok(full.queries<=small.queries+2,`query growth ${small.queries}→${full.queries}`);assert.ok(full.queries<20,`unexpected query budget ${full.queries}`);
    for(const row of full.data.items){assert.equal(row.owner_unit_name,tag);assert.equal(row.routing_permissions.can_assign,row.reporter_id!==a.id);if(row.reporter_id===a.id){assert.ok(!row.routing_explanation);assert.ok(!row.routing_evidence);}else{assert.equal(row.routing_explanation.reason,'PRIVATE_ROUTING_REASON');assert.ok(row.routing_assignable_agents.every(actor=>actor.id!==row.reporter_id));}}
    const publicList=await measured(end);assert.ok(publicList.data.items.every(row=>row.reporter_id===end.id&&!row.routing_evidence&&!row.routing_explanation&&!row.routing_assignable_agents));
    assert.equal((await measured(outsider)).data.items.length,0);
    const adminList=await measured(admin);assert.equal(adminList.data.items.length,30);assert.ok(adminList.data.items.every(row=>row.routing_permissions.can_assign));
    const rows=await db('tickets').whereIn('id',tickets).limit(6);rows.push({...rows[0],status:'RESOLVED'},{...rows[1],routing_status:null,routing_evidence:null});
    const keys=['routing_permissions','routing_assignable_agents','owner_unit_name','owner_unit_code','routing_explanation','routing_evidence'];const projection=row=>Object.fromEntries(keys.filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]));
    const aContext=await routingPresentationContext(db,a,rows);
    for(const user of [admin,a,end,outsider]){const context=await routingPresentationContext(db,user,rows);for(const row of rows){const original=await presentRouting(db,user,row,new Map()),batched=await presentRouting(db,user,row,new Map(),context),wrongActor=await presentRouting(db,user,row,new Map(),aContext);assert.deepEqual(projection(batched),projection(original));assert.deepEqual(projection(wrongActor),projection(original));}}
    await db('support_unit_memberships').where({unit_id:unit,user_id:b.id}).update({is_available:false});const unavailable=await measured(a);assert.ok(unavailable.data.items.every(row=>!(row.routing_assignable_agents||[]).some(candidate=>candidate.id===b.id)));
    await db('support_unit_memberships').where({unit_id:unit,user_id:a.id}).delete();const revoked=await measured(a);assert.ok(revoked.data.items.length>0);assert.ok(revoked.data.items.every(row=>row.reporter_id===a.id&&!row.routing_permissions.can_assign&&!row.routing_explanation&&!row.routing_evidence));
  }finally{process.env.TICKET_ROUTING_ENABLED=old||'false';if(tickets.length)await db('tickets').whereIn('id',tickets).delete();if(unit){await db('support_unit_memberships').where({unit_id:unit}).delete();await db('support_units').where({id:unit}).delete();}if(users.length)await db('users').whereIn('id',users).delete();await db.destroy();}
});
