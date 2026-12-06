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
import {createDatabaseConfig} from '../../../knexfile.js';
import {DatabaseSessionStore} from '../../src/db/sessionStore.js';
import * as service from '../../src/services/assetService.js';
import {assetContent,allocationContent,maintenanceContent,maintenanceToday,assetShare} from '../../src/validators/assetValidator.js';

test('B09 personal privacy, organizational custody, maintenance and immutable ticket snapshots',{skip:process.env.RUN_IMPROVEMENT_INTEGRATION!=='1'},async t=>{
  assert.equal(config.nodeEnv,'test');assert.equal(config.db.name,'smart_it_helpdesk_new_test');assert.equal(config.db.port,13307);const [[identity]]=await db.raw('SELECT @@datadir AS dir,@@port AS port,CURRENT_USER() AS account');assert.equal(identity.port,13307);assert.equal(identity.account,'sih_new_test@127.0.0.1');assert.equal(path.resolve(identity.dir).toLowerCase(),path.resolve(process.env.ISOLATED_IMPROVEMENT_DATADIR).toLowerCase());assert.ok(path.resolve(identity.dir).toLowerCase().startsWith(path.resolve('work/production-improvements/mysql-').toLowerCase()));
  const migration=knex(createDatabaseConfig('test','migration'));try{await migration.migrate.latest();}finally{await migration.destroy();}
  const users=[],assets=[],tickets=[],units=[],sids=[],store=new DatabaseSessionStore();let admin,agent,end,other,peer,unit,personal,org,ticket;
  const specification={manufacturer:'Synthetic maker',model:'Model fixture',cpu:'CPU supplied manually',memory:'8 GB',storage:'256 GB',os:'Windows fixture',note:''};
  const content=(patch={})=>assetContent({ownership:'PERSONAL',asset_code:'B09-'+randomUUID().slice(0,8),name:'Personal synthetic laptop',type:'LAPTOP',support_unit_id:null,status:'IN_USE',serial_number:'PRIVATE-SERIAL-FIXTURE',specifications:specification,purchased_on:'2026-01-01',warranty_until:'2027-01-01',is_archived:false,version:0,request_id:randomUUID(),...patch});
  async function actor(role,label=''){const[id]=await db('users').insert({role,email:`asset-${randomUUID()}@example.invalid`,full_name:'B09 fixture '+role+label,is_active:true});users.push(id);return{id,role};}
  async function create(who,patch={}){const input=content(patch),result=await service.saveAsset(who,null,input);assets.push(result.id);return result.id;}
  const current=id=>db('assets').where({id}).first();
  const allocate=(action,version,assignee_id=null,condition='IN_STOCK')=>allocationContent({action,assignee_id,condition,reason:'Synthetic custody check, not a real allocation.',version,request_id:randomUUID()});
  const maintenance=(patch={})=>maintenanceContent({performed_on:maintenanceToday(),outcome:'PASS',visibility:'INTERNAL',summary:'Private maintenance details for authorized IT only.',next_due_on:null,confirmed:true,version:1,request_id:randomUUID(),...patch});
  const share=(id,version,patch={})=>assetShare({asset_id:id,asset_version:version,include_specs:false,include_serial:false,confirmed:true,request_id:randomUUID(),...patch});
  try{
    admin=await actor('ADMIN');agent=await actor('IT_AGENT');peer=await actor('IT_AGENT');end=await actor('END_USER');other=await actor('END_USER');
    [unit]=await db('support_units').insert({code:'B09_'+randomUUID().slice(0,8),name:'B09 asset support',is_active:true});units.push(unit);await db('support_unit_memberships').insert({unit_id:unit,user_id:agent.id,is_available:true});
    [ticket]=await db('tickets').insert({ticket_code:randomUUID().replaceAll('-',''),title:'B09 device support fixture',description:'Synthetic support only',reporter_id:end.id,assignee_id:agent.id,owner_unit_id:unit,routing_status:'ASSIGNED',status:'IN_PROGRESS'});tickets.push(ticket);
    await t.test('personal creation is scoped even from Admin, concurrent UUID and namespaced code are real constraints',async()=>{
      const input=content({asset_code:'B09-PRIVATE-'+randomUUID().slice(0,5)});const results=await Promise.all([service.saveAsset(end,null,input),service.saveAsset(end,null,input)]);personal=results[0].id;assets.push(personal);assert.equal(results[1].id,personal);assert.equal(results.filter(row=>row.replayed).length,1);
      assert.equal((await current(personal)).personal_owner_id,end.id);await assert.rejects(service.readAsset(admin,personal),e=>e.statusCode===404);await assert.rejects(service.readAsset(other,personal),e=>e.statusCode===404);assert.ok(!(await service.listAssets(admin,{})).items.some(row=>row.id===personal));
      await assert.rejects(service.saveAsset(end,null,content({asset_code:input.asset_code.toLowerCase()})),e=>e.code==='ASSET_CODE_EXISTS');const another=await create(other,{asset_code:input.asset_code});assert.ok(another!==personal);assert.equal((await db('asset_events').where({asset_id:personal})).length,1);
      await assert.rejects(service.saveAsset(admin,personal,content({version:1})),e=>e.statusCode===404);
    });
    await t.test('organization creation and direct custody fields cannot bypass Admin allocation',async()=>{
      await assert.rejects(service.saveAsset({...agent,role:'ADMIN'},null,content({ownership:'ORGANIZATION',status:'IN_STOCK',support_unit_id:unit})),e=>e.statusCode===403);
      org=await create(admin,{ownership:'ORGANIZATION',status:'IN_STOCK',support_unit_id:unit,name:'Organization lab laptop'});await assert.rejects(service.readAsset(end,org),e=>e.statusCode===404);
      await assert.rejects(service.saveAsset(admin,org,content({ownership:'ORGANIZATION',status:'IN_USE',support_unit_id:unit,version:1})),e=>e.statusCode===409);await assert.rejects(service.allocateAsset(agent,org,allocate('ASSIGN',1,end.id)),e=>e.statusCode===403);
    });
    await t.test('concurrent assign has one winner, retry is safe, assignee gains scoped read only',async()=>{
      const input=allocate('ASSIGN',1,end.id);const result=await service.allocateAsset(admin,org,input);assert.equal(result.version,2);assert.equal((await service.allocateAsset(admin,org,input)).replayed,true);assert.equal((await service.readAsset(end,org)).permissions.can_edit,false);assert.equal((await service.readAsset(end,org)).assignee_id,end.id);await assert.rejects(service.readAsset(other,org),e=>e.statusCode===404);
      const spare=await create(admin,{ownership:'ORGANIZATION',status:'IN_STOCK',support_unit_id:unit});const results=await Promise.allSettled([service.allocateAsset(admin,spare,allocate('ASSIGN',1,end.id)),service.allocateAsset(admin,spare,allocate('ASSIGN',1,other.id))]);assert.equal(results.filter(row=>row.status==='fulfilled').length,1);assert.equal(results.filter(row=>row.status==='rejected')[0].reason.code,'ASSET_VERSION_CONFLICT');
      await assert.rejects(service.assetAssignees(end,{}),e=>e.statusCode===403);const options=await service.assetAssignees(admin,{q:'B09 fixture'});assert.ok(options.items.length<=20);assert.ok(!JSON.stringify(options).includes('@example.invalid'));
    });
    await t.test('explicit snapshot excludes unselected specs/serial, deduplicates and never grants personal-source access',async()=>{
      const before=await db('tickets').where({id:ticket}).first(),input=share(personal,1);const result=await service.shareAssetToTicket(end,ticket,input);assert.equal((await service.shareAssetToTicket(end,ticket,input)).id,result.id);assert.equal((await service.shareAssetToTicket(end,ticket,{...input,request_id:randomUUID()})).id,result.id);
      const read=await service.readTicketAssets(agent,ticket);assert.equal(read.items.length,1);assert.equal(read.items[0].snapshot.specifications,undefined);assert.equal(read.items[0].snapshot.serial_number,undefined);await assert.rejects(service.readAsset(agent,personal),e=>e.statusCode===404);await assert.rejects(service.readAsset(admin,personal),e=>e.statusCode===404);await assert.rejects(service.readTicketAssets(other,ticket),e=>e.statusCode===404);
      const next=share(personal,1,{include_specs:true,include_serial:true});await service.shareAssetToTicket(end,ticket,next);const snapshot=(await service.readTicketAssets(agent,ticket)).items[0];assert.equal(snapshot.snapshot.specifications.memory,'8 GB');assert.equal(snapshot.snapshot.serial_number,'PRIVATE-SERIAL-FIXTURE');
      await service.saveAsset(end,personal,content({asset_code:(await current(personal)).asset_code,version:1,serial_number:'CHANGED-SERIAL',specifications:{...specification,memory:'16 GB'}}));const retained=(await service.readTicketAssets(agent,ticket)).items.find(row=>row.id===snapshot.id);assert.equal(retained.snapshot.specifications.memory,'8 GB');assert.equal(retained.snapshot.serial_number,'PRIVATE-SERIAL-FIXTURE');
      const after=await db('tickets').where({id:ticket}).first();for(const key of ['version','status','first_response_at','response_deadline_at','resolution_deadline_at'])assert.deepEqual(after[key],before[key]);
    });
    await t.test('snapshot current assignee and membership are rechecked; personal device cannot be shared by another handler',async()=>{
      await db('tickets').where({id:ticket}).update({assignee_id:peer.id});assert.equal((await service.readTicketAssets(agent,ticket)).items.length,0);await db('tickets').where({id:ticket}).update({assignee_id:agent.id});
      await db('support_unit_memberships').where({unit_id:unit,user_id:agent.id}).delete();assert.equal((await service.readTicketAssets(agent,ticket)).items.length,0);await assert.rejects(service.readAsset(agent,org),e=>e.statusCode===404);await db('support_unit_memberships').insert({unit_id:unit,user_id:agent.id,is_available:true});
      const agentPersonal=await create(agent);await assert.rejects(service.shareAssetToTicket(agent,ticket,share(agentPersonal,1)),e=>e.statusCode===403);
    });
    await t.test('maintenance has current unit permissions, private/public projections and immutable results without auto status changes',async()=>{
      const before=await current(org);await service.addAssetMaintenance(agent,org,maintenance({version:2}));const hidden=await service.readAsset(end,org);assert.equal(hidden.maintenance.length,0);const history=await service.assetHistory(end,org);assert.ok(!JSON.stringify(history).includes('Private maintenance'));
      const publicInput=maintenance({visibility:'PUBLIC',summary:'Device checked and ready for the original task.',version:3});await service.addAssetMaintenance(agent,org,publicInput);assert.equal((await service.addAssetMaintenance(agent,org,publicInput)).replayed,true);assert.equal((await service.readAsset(end,org)).maintenance.length,1);assert.equal((await service.readAsset(agent,org)).maintenance.length,2);
      const after=await current(org);assert.equal(after.status,before.status);assert.equal(after.assignee_id,before.assignee_id);await assert.rejects(service.addAssetMaintenance(end,org,maintenance({version:4})),e=>e.statusCode===403);
      await db('support_unit_memberships').where({unit_id:unit,user_id:agent.id}).delete();await assert.rejects(service.addAssetMaintenance(agent,org,maintenance({version:4})),e=>e.statusCode===404);await db('support_unit_memberships').insert({unit_id:unit,user_id:agent.id,is_available:true});
    });
    await t.test('reclaim revokes source access, records actual condition, and existing ticket snapshot remains immutable',async()=>{
      await service.shareAssetToTicket(end,ticket,share(org,4,{include_specs:true}));await service.allocateAsset(admin,org,allocate('RECLAIM',4,null,'MAINTENANCE'));const row=await current(org);assert.equal(row.status,'MAINTENANCE');assert.equal(row.assignee_id,null);await assert.rejects(service.readAsset(end,org),e=>e.statusCode===404);assert.ok((await service.readTicketAssets(end,ticket)).items.some(item=>item.asset_id===org));await assert.rejects(service.allocateAsset(admin,org,allocate('ASSIGN',5,other.id)),e=>e.statusCode===409);
      const input=content({ownership:'ORGANIZATION',asset_code:row.asset_code,status:'IN_STOCK',support_unit_id:unit,version:5});await service.saveAsset(admin,org,input);await service.allocateAsset(admin,org,allocate('ASSIGN',6,other.id));assert.equal((await service.readAsset(other,org)).assignee_id,other.id);await assert.rejects(service.readAsset(end,org),e=>e.statusCode===404);
    });
    await t.test('Admin downgrade and allocation follow Admin-first locks without a target-user lock cycle',async()=>{
      const a=await actor('ADMIN',' A'),b=await actor('ADMIN',' B'),spare=await create(admin,{ownership:'ORGANIZATION',status:'IN_STOCK'});assert.ok(a.id<b.id);
      const roleTxn=await db.transaction();let pending,startedResolve;const started=new Promise(resolve=>{startedResolve=resolve;});const listen=query=>{if(/users/.test(query.sql)&&/for share|lock in share mode/i.test(query.sql))startedResolve();};db.on('query',listen);
      try{
        await roleTxn('users').where({role:'ADMIN',is_active:true}).where('id','<=',a.id).orderBy('id').forUpdate();
        pending=service.allocateAsset(b,spare,allocate('ASSIGN',1,a.id)).then(value=>({value}),error=>({error}));await started;await roleTxn.raw('SELECT SLEEP(0.15)');
        await roleTxn('users').where({id:b.id}).forUpdate().noWait().first();await roleTxn('users').where({id:b.id}).update({role:'IT_AGENT'});await roleTxn.commit();
        const outcome=await pending;assert.equal(outcome.error?.statusCode,403);assert.equal((await current(spare)).assignee_id,null);assert.equal((await db('asset_events').where({asset_id:spare,action:'ASSIGNED'})).length,0);
      }finally{db.off('query',listen);if(!roleTxn.isCompleted())await roleTxn.rollback();if(pending)await pending;}
    });
    await t.test('HTTP refreshes role and rejects CSRF/forged owner fields; closed tickets reject new snapshots',async()=>{
      const sid=randomUUID(),csrf=randomUUID();sids.push(sid);await promisify(store.set.bind(store))(sid,{cookie:{expires:new Date(Date.now()+120000)},user:{id:end.id,role:'ADMIN'},csrfToken:csrf});const cookie=`${config.session.name}=${encodeURIComponent('s:'+signature.sign(sid,config.session.secret))}`;
      assert.equal((await request(app).get('/api/v1/assets')).status,401);assert.equal((await request(app).get('/api/v1/assets/assignees').set('Cookie',cookie)).status,403);assert.equal((await request(app).post('/api/v1/assets').set('Cookie',cookie).send(content())).status,403);
      assert.equal((await request(app).post('/api/v1/assets').set('Cookie',cookie).set('Origin',config.clientUrl).set('X-CSRF-Token',csrf).send({...content(),personal_owner_id:other.id})).status,400);
      await db('tickets').where({id:ticket}).update({status:'CLOSED'});await assert.rejects(service.shareAssetToTicket(end,ticket,share(personal,2)),e=>e.statusCode===409);
    });
  }finally{
    if(tickets.length){await db('ticket_asset_snapshots').whereIn('ticket_id',tickets).delete();await db('audit_logs').where({entity_type:'ticket'}).whereIn('entity_id',tickets.map(String)).delete();await db('tickets').whereIn('id',tickets).delete();}
    if(assets.length){await db('asset_maintenance').whereIn('asset_id',assets).delete();await db('asset_events').whereIn('asset_id',assets).delete();await db('audit_logs').where({entity_type:'asset'}).whereIn('entity_id',assets).delete();await db('assets').whereIn('id',assets).delete();}
    if(units.length){await db('support_unit_memberships').whereIn('unit_id',units).delete();await db('support_units').whereIn('id',units).delete();}if(sids.length)await db('sessions').whereIn('session_id',sids).delete();if(users.length)await db('users').whereIn('id',users).delete();await db.destroy();
  }
});
