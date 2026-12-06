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
import * as service from '../../src/services/appointmentService.js';
import * as v from '../../src/validators/appointmentValidator.js';
import {getUserNotificationInbox} from '../../src/services/notificationService.js';
import {findNotificationWithRecipient} from '../../src/repositories/notificationRepository.js';
test('B10 actual MySQL appointments: mutexes, scoped history, replay, notifications and lifecycle',{skip:process.env.RUN_IMPROVEMENT_INTEGRATION!=='1'},async t=>{
  assert.equal(config.nodeEnv,'test');assert.equal(config.db.port,13307);assert.equal(config.db.name,'smart_it_helpdesk_new_test');const[[identity]]=await db.raw('SELECT @@datadir AS dir,@@port AS port,CURRENT_USER() AS account');assert.equal(identity.port,13307);assert.equal(identity.account,'sih_new_test@127.0.0.1');assert.equal(path.resolve(identity.dir).toLowerCase(),path.resolve(process.env.ISOLATED_IMPROVEMENT_DATADIR).toLowerCase());assert.ok(path.resolve(identity.dir).toLowerCase().startsWith(path.resolve('work/production-improvements/mysql-').toLowerCase()));
  const migrator=knex(createDatabaseConfig('test','migration'));try{await migrator.migrate.latest();}finally{await migrator.destroy();}
  const users=[],slots=[],appointments=[],tickets=[],sids=[],store=new DatabaseSessionStore();let booked,mainSlot;
  async function actor(role){const[id]=await db('users').insert({role,email:`appointment-${randomUUID()}@example.invalid`,full_name:'B10 synthetic '+role,is_active:true});users.push(id);return{id,role};}
  const admin=await actor('ADMIN'),staff=await actor('IT_AGENT'),peer=await actor('IT_AGENT'),end=await actor('END_USER'),other=await actor('END_USER');
  const start=offset=>new Date(Date.now()+86400000+offset*3600000).toISOString();
  const slotInput=(owner,offset=0)=>v.appointmentSlot({staff_id:owner.id,starts_at:start(offset),ends_at:start(offset+.5),venue:'Synthetic IT desk',confirmed:true,request_id:randomUUID()});
  async function slot(owner,offset=0){const input=slotInput(owner,offset),r=await service.createAppointmentSlot(owner,input,db);slots.push(r.id);return r.id;}
  const booking=(id,patch={})=>v.appointmentBooking({slot_id:id,ticket_id:null,subject:'Synthetic Wi-Fi support',note:'PRIVATE_APPOINTMENT_NOTE',confirmed:true,request_id:randomUUID(),...patch});
  async function book(who,id,patch={}){const input=booking(id,patch),r=await service.bookAppointment(who,input,db);appointments.push(r.id);return{input,result:r};}
  const action=(kind,version=1,patch={})=>v.appointmentAction({action:kind,reason:'Synthetic actual action confirmation',confirmed:true,version,request_id:randomUUID(),...patch});
  try{
    await t.test('overlapping staff slots serialize while touching boundaries are allowed',async()=>{
      const missing=2147483647;assert.equal(await db('users').where({id:missing}).first(),undefined);await assert.rejects(service.createAppointmentSlot(admin,{...slotInput(staff,2),staff_id:missing}),{statusCode:400,code:'APPOINTMENT_STAFF_UNAVAILABLE'});assert.equal(await db('appointment_principals').where({user_id:missing}).first(),undefined);
      const first=slotInput(staff,0),second={...first,request_id:randomUUID()};const results=await Promise.allSettled([service.createAppointmentSlot(staff,first),service.createAppointmentSlot(staff,second)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);for(const r of results)if(r.status==='fulfilled'){mainSlot=r.value.id;slots.push(mainSlot);}else assert.equal(r.reason.statusCode,409);
      const adjacent=v.appointmentSlot({...first,starts_at:first.ends_at,ends_at:start(1),request_id:randomUUID()});const r=await service.createAppointmentSlot(staff,adjacent);slots.push(r.id);await assert.rejects(service.createAppointmentSlot(end,slotInput(staff,2)),{statusCode:403});
    });
    await t.test('two requesters cannot reserve one slot; UUID retry produces one booking/event pair',async()=>{
      const inputs=[booking(mainSlot),booking(mainSlot)],people=[end,other];const results=await Promise.allSettled(people.map((person,i)=>service.bookAppointment(person,inputs[i])));assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
      for(const r of results)if(r.status==='fulfilled'){appointments.push(r.value.id);booked=await db('support_appointments').where({id:r.value.id}).first();}else assert.equal(r.reason.statusCode,409);
      const owner=booked.requester_id===end.id?end:other;
      const winningInput=inputs[people.findIndex(person=>person.id===owner.id)];assert.equal((await service.bookAppointment(owner,winningInput)).replayed,true);assert.equal(await db('appointment_events').where({appointment_id:booked.id,action:'BOOKED'}).count('* as n').first().then(r=>Number(r.n)),1);
      assert.equal((await service.listAppointmentSlots(owner,{from:start(0).slice(0,10),to:start(24).slice(0,10)})).items.some(s=>s.id===mainSlot),false);await assert.rejects(service.cancelAppointmentSlot(staff,mainSlot,v.slotCancellation({reason:'Synthetic occupied slot cancellation',confirmed:true,version:1,request_id:randomUUID()})),e=>e.statusCode===409);
      await assert.rejects(service.changeAppointment(staff,booked.id,action('COMPLETE')),{statusCode:409,code:'APPOINTMENT_NOT_STARTED'});
    });
    await t.test('requester overlap across two different staff is serialized too',async()=>{
      const one=await slot(staff,3),two=await slot(peer,3),inputs=[booking(one),booking(two)];const results=await Promise.allSettled(inputs.map(input=>service.bookAppointment(end,input)));assert.equal(results.filter(r=>r.status==='fulfilled').length,1);for(const r of results)if(r.status==='fulfilled')appointments.push(r.value.id);else assert.equal(r.reason.code,'APPOINTMENT_BOOKING_OVERLAP',r.reason.sql||r.reason.message);
    });
    await t.test('disjoint participants can book parallel staff slots without join-lock deadlocks',async()=>{
      for(let i=0;i<4;i++){const one=await slot(staff,15+i*2),two=await slot(peer,15+i*2),results=await Promise.allSettled([service.bookAppointment(end,booking(one)),service.bookAppointment(other,booking(two))]);assert.deepEqual(results.map(r=>r.status),['fulfilled','fulfilled'],results.map(r=>r.reason?.code||'OK').join(','));for(const r of results)appointments.push(r.value.id);}
    });
    await t.test('reschedule versus another booking leaves one reservation and no partial move',async()=>{
      const first=await book(end,await slot(staff,30)),target=await slot(staff,32),reschedule=action('RESCHEDULE',1,{slot_id:target});const results=await Promise.allSettled([service.changeAppointment(end,first.result.id,reschedule),service.bookAppointment(other,booking(target))]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);if(results[1].status==='fulfilled')appointments.push(results[1].value.id);for(const r of results)if(r.status==='rejected')assert.equal(r.reason.statusCode,409);
      const final=await db('support_appointments').where({id:first.result.id}).first();assert.equal(final.slot_id,results[0].status==='fulfilled'?target:first.input.slot_id);assert.equal(Number((await db('support_appointments').where({reserved_slot_id:target}).count('* as n').first()).n),1);
    });
    await t.test('same-staff reschedule is atomic; old request replay after slot change stays idempotent',async()=>{
      const owner=booked.requester_id===end.id?end:other,newSlot=await slot(staff,5),input=action('RESCHEDULE',1,{slot_id:newSlot});const r=await service.changeAppointment(owner,booked.id,input);assert.equal(r.version,2);assert.equal((await service.changeAppointment(owner,booked.id,input)).replayed,true);assert.equal((await db('support_appointments').where({id:booked.id}).first()).slot_id,newSlot);
      assert.equal(await db('appointment_events').where({appointment_id:booked.id,action:'RESCHEDULE'}).count('* as n').first().then(r=>Number(r.n)),1);await assert.rejects(service.changeAppointment(owner,booked.id,action('RESCHEDULE',2,{slot_id:await slot(peer,6)})),{statusCode:400});
      const cancelled=action('CANCEL',2);await service.changeAppointment(owner,booked.id,cancelled);assert.equal((await service.changeAppointment(owner,booked.id,cancelled)).replayed,true);assert.equal((await db('support_appointments').where({id:booked.id}).first()).reserved_slot_id,null);
      const replacement=owner.id===end.id?other:end;assert.ok((await book(replacement,newSlot)).result.id);
    });
    await t.test('private appointments and history stay participant scoped; public availability has no requester content',async()=>{
      const owner=booked.requester_id===end.id?end:other,outsider=owner.id===end.id?other:end;
      assert.equal((await service.readAppointment(owner,booked.id)).note,'PRIVATE_APPOINTMENT_NOTE');assert.equal((await service.readAppointment(staff,booked.id)).note,'PRIVATE_APPOINTMENT_NOTE');await assert.rejects(service.readAppointment(outsider,booked.id),{statusCode:404});await assert.rejects(service.appointmentHistory(outsider,booked.id),{statusCode:404});
      const publicSlots=await service.listAppointmentSlots(outsider,{});assert.ok(publicSlots.items.every(s=>!('requester_id'in s)&&!('note'in s)&&!('subject'in s)));assert.ok((await service.appointmentHistory(owner,booked.id)).items.length>=3);await assert.rejects(service.listAppointmentSlots(outsider,{manage:'true'}),{statusCode:403});
    });
    await t.test('ticket reference never grants ticket access to the appointment technician',async()=>{
      const[id]=await db('tickets').insert({ticket_code:randomUUID().replaceAll('-',''),title:'B10 private linked ticket',description:'Synthetic source authorization check',reporter_id:end.id,assignee_id:peer.id,status:'IN_PROGRESS'});tickets.push(id);const r=await book(end,await slot(staff,8),{ticket_id:id});assert.equal((await service.readAppointment(end,r.result.id)).ticket_id,id);assert.equal((await service.readAppointment(staff,r.result.id)).ticket_id,null);
      await db('tickets').where({id}).update({reporter_id:other.id,assignee_id:peer.id});assert.equal((await service.readAppointment(end,r.result.id)).ticket_id,null);assert.ok(!(await service.appointmentHistory(end,r.result.id)).items.some(e=>Object.hasOwn(e.snapshot,'ticket_id')));
    });
    await t.test('dispatch eligibility does not inherit Admin read-all after a staff role change',async()=>{
      const notice=await db('notifications').where({appointment_id:booked.id,recipient_id:staff.id}).first('id');assert.ok(notice);assert.ok(await findNotificationWithRecipient(notice.id));await db('users').where({id:staff.id}).update({role:'ADMIN'});
      assert.ok(await service.readAppointment({...staff,role:'ADMIN'},booked.id));assert.equal(await findNotificationWithRecipient(notice.id),null);assert.ok(!(await getUserNotificationInbox(staff.id)).items.some(n=>n.appointment_id===booked.id));await db('users').where({id:staff.id}).update({role:'IT_AGENT'});
      const ownNotice=await db('notifications').where({recipient_id:end.id,notification_type:'APPOINTMENT_UPDATE'}).first('id');await db('users').where({id:end.id}).update({is_active:false});try{assert.equal(await findNotificationWithRecipient(ownNotice.id),null);await assert.rejects(getUserNotificationInbox(end.id),{statusCode:401});}finally{await db('users').where({id:end.id}).update({is_active:true});}
    });
    await t.test('past fixture completion is manual, idempotent and races cancellation through one version',async()=>{
      async function past(){const sid=randomUUID(),id=randomUUID();slots.push(sid);appointments.push(id);await db('appointment_slots').insert({id:sid,staff_id:staff.id,starts_at:new Date(Date.now()-7200000),ends_at:new Date(Date.now()-5400000),venue:'Synthetic past appointment fixture',created_by:admin.id,creation_hash:'a'.repeat(64),created_at:new Date(Date.now()-10800000)});await db('support_appointments').insert({id,slot_id:sid,staff_id:staff.id,requester_id:end.id,subject:'Synthetic past support fixture',creation_hash:'a'.repeat(64),created_at:new Date(Date.now()-10800000)});return id;}
      const id=await past(),complete=action('COMPLETE');await assert.rejects(service.changeAppointment(end,id,complete),{statusCode:403});assert.equal((await service.changeAppointment(staff,id,complete)).version,2);assert.equal((await service.changeAppointment(staff,id,complete)).replayed,true);assert.equal((await service.readAppointment(end,id)).status,'COMPLETED');
      const raced=await past(),results=await Promise.allSettled([service.changeAppointment(staff,raced,action('COMPLETE')),service.changeAppointment(admin,raced,action('CANCEL'))]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);for(const r of results)if(r.status==='rejected')assert.equal(r.reason.statusCode,409);assert.equal(Number((await db('appointment_events').where({appointment_id:raced}).count('* as n').first()).n),1);
    });
    await t.test('staff downgrade while booking waits is observed before committing a reservation',async()=>{
      const target=await slot(staff,40),input=booking(target),roleTxn=await db.transaction();let pending,release;const started=new Promise(r=>release=r),listen=q=>{if(/from `users`/.test(q.sql)&&/order by `id`/.test(q.sql)&&/lock in share mode|for share/i.test(q.sql))release();};
      try{await roleTxn('users').where({role:'ADMIN',is_active:true}).orderBy('id').select('id').forUpdate();db.on('query',listen);pending=service.bookAppointment(end,input).then(value=>({value}),error=>({error}));await Promise.race([started,new Promise((_,reject)=>setTimeout(()=>reject(Error('booking did not wait for Admin-first guard')),5000))]);db.off('query',listen);await roleTxn('users').where({id:staff.id}).update({role:'END_USER'});await roleTxn.commit();const result=await pending;assert.equal(result.error?.code,'APPOINTMENT_STAFF_UNAVAILABLE');assert.equal(await db('support_appointments').where({id:input.request_id}).first(),undefined);}
      finally{db.off('query',listen);if(!roleTxn.isCompleted())await roleTxn.rollback();if(pending)await pending;await db('users').where({id:staff.id}).update({role:'IT_AGENT'});}
    });
    await t.test('HTTP uses current role and CSRF; direct write fields cannot forge participants',async()=>{
      const sid=randomUUID(),csrf=randomUUID();sids.push(sid);await promisify(store.set.bind(store))(sid,{cookie:{expires:new Date(Date.now()+120000)},user:{...end,role:'ADMIN'},csrfToken:csrf});const cookie=`${config.session.name}=${encodeURIComponent('s:'+signature.sign(sid,config.session.secret))}`;
      assert.equal((await request(app).get('/api/v1/appointments')).status,401);assert.equal((await request(app).post('/api/v1/appointment-slots').set('Cookie',cookie).set('Origin',config.clientUrl).set('X-CSRF-Token',csrf).send(slotInput(staff,10))).status,403);
      assert.equal((await request(app).post('/api/v1/appointments').set('Cookie',cookie).send(booking(mainSlot))).status,403);assert.equal((await request(app).post('/api/v1/appointments').set('Cookie',cookie).set('Origin',config.clientUrl).set('X-CSRF-Token',csrf).send({...booking(mainSlot),requester_id:other.id})).status,400);
    });
  }finally{
    const appts=await db('support_appointments').whereIn('requester_id',users).pluck('id');for(const id of appts)if(!appointments.includes(id))appointments.push(id);const allSlots=await db('appointment_slots').whereIn('staff_id',users).pluck('id');for(const id of allSlots)if(!slots.includes(id))slots.push(id);
    if(appointments.length){const notices=await db('notifications').whereIn('appointment_id',appointments).pluck('id');if(notices.length){await db('email_outbox').whereIn('notification_id',notices).delete();await db('notifications').whereIn('id',notices).delete();}await db('appointment_events').whereIn('appointment_id',appointments).delete();await db('audit_logs').where({entity_type:'support_appointment'}).whereIn('entity_id',appointments).delete();await db('support_appointments').whereIn('id',appointments).delete();}
    if(slots.length){await db('appointment_events').whereIn('slot_id',slots).delete();await db('audit_logs').where({entity_type:'appointment_slot'}).whereIn('entity_id',slots).delete();await db('appointment_slots').whereIn('id',slots).delete();}if(tickets.length)await db('tickets').whereIn('id',tickets).delete();if(users.length)await db('appointment_principals').whereIn('user_id',users).delete();if(sids.length)await db('sessions').whereIn('session_id',sids).delete();if(users.length)await db('users').whereIn('id',users).delete();await db.destroy();
  }
});
