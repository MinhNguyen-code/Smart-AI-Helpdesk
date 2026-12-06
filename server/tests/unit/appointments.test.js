import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {appointmentTimestamp,appointmentSlot,appointmentBooking,appointmentAction,appointmentRange,appointmentNumber} from '../../src/validators/appointmentValidator.js';
test('appointment timestamps require explicit zone, real calendar dates and bounded slots',()=>{
  assert.equal(appointmentTimestamp('2026-12-06T00:30:00+07:00'),'2026-12-05T17:30:00.000Z');
  for(const value of ['2026-02-31T10:00:00+07:00','2026-12-06T25:00:00Z','2026-12-06T10:00','2026-12-06T10:00:00+14:01','2026-12-06T10:00:60Z'])assert.throws(()=>appointmentTimestamp(value),{statusCode:400});
  const input={staff_id:7,starts_at:'2026-12-06T10:00+07:00',ends_at:'2026-12-06T10:30+07:00',venue:'Bàn hỗ trợ IT',confirmed:true,request_id:randomUUID()};assert.equal(appointmentSlot(input).starts_at,'2026-12-06T03:00:00.000Z');
  for(const patch of [{ends_at:'2026-12-06T10:05+07:00'},{ends_at:'2026-12-06T12:30+07:00'},{staff_id:true},{confirmed:false},{reporter_id:1}])assert.throws(()=>appointmentSlot({...input,...patch}),{statusCode:400});
});
test('booking/action shapes reject forged participant/status fields and require explicit evidence confirmation',()=>{
  const input={slot_id:randomUUID(),ticket_id:null,subject:'Hỗ trợ kết nối',note:'password=synthetic-hidden',confirmed:true,request_id:randomUUID()};assert.ok(!appointmentBooking(input).note.includes('synthetic-hidden'));
  for(const patch of [{requester_id:99},{staff_id:4},{status:'COMPLETED'},{confirmed:false},{note:'x'.repeat(1001)}])assert.throws(()=>appointmentBooking({...input,...patch}),{statusCode:400});
  const change={action:'COMPLETE',reason:'Đã ghi nhận kết quả thực tế',confirmed:true,version:1,request_id:randomUUID()};assert.equal(appointmentAction(change).action,'COMPLETE');assert.throws(()=>appointmentAction({...change,version:'1'}),{statusCode:400});assert.throws(()=>appointmentAction({...change,slot_id:randomUUID()}),{statusCode:400});assert.throws(()=>appointmentAction({...change,action:'RESCHEDULE'}),{statusCode:400});
});
test('appointment list is bounded by a real UTC+7 calendar range and decimal IDs',()=>{
  const range=appointmentRange({from:'2026-12-01',to:'2026-12-31',staff_id:'7'});assert.equal(range.start,'2026-11-30T17:00:00.000Z');assert.equal(range.end,'2026-12-31T17:00:00.000Z');assert.equal(range.staff_id,7);
  for(const query of [{from:'2026-12-01',to:'2027-01-01'},{from:'2026-02-31'},{from:'2026-12-10',to:'2026-12-01'},{manage:'yes'},{page:'1e2'},{role:'ADMIN'}])assert.throws(()=>appointmentRange(query),{statusCode:400});
  for(const id of [true,null,{},'0x20',0,-1])assert.throws(()=>appointmentNumber(id),{statusCode:400});
});
