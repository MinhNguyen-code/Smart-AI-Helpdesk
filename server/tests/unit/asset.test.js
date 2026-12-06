import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import knex from 'knex';
import {assetContent,allocationContent,maintenanceContent,maintenanceToday,assetShare,assetQuery} from '../../src/validators/assetValidator.js';
import {visibleAssets} from '../../src/repositories/assetRepository.js';
const body=patch=>({ownership:'PERSONAL',asset_code:'MY-LAPTOP',name:'My laptop',type:'LAPTOP',support_unit_id:null,status:'IN_USE',serial_number:'',specifications:{manufacturer:'',model:'',cpu:'',memory:'',storage:'',os:'',note:''},purchased_on:null,warranty_until:null,is_archived:false,version:0,request_id:randomUUID(),...patch});
test('asset boundaries reject forged ownership/assignment, invalid dates and unconfirmed sharing',()=>{
  assert.throws(()=>assetContent(body({personal_owner_id:88})));
  assert.throws(()=>assetContent(body({assignee_id:88})));
  assert.throws(()=>assetContent(body({specifications:{password:'secret'}})));
  assert.throws(()=>assetContent(body({purchased_on:'2026-02-30'})));
  assert.throws(()=>assetContent(body({purchased_on:'2026-12-05',warranty_until:'2026-12-04'})));
  const valid=assetContent(body({specifications:{...body().specifications,note:'password=never-store'}}));assert.ok(!valid.specifications.note.includes('never-store'));
  assert.throws(()=>allocationContent({action:'ASSIGN',assignee_id:2,condition:'RETIRED',reason:'Do not assign retired assets',version:1,request_id:randomUUID()}));
  assert.throws(()=>assetShare({asset_id:randomUUID(),asset_version:1,include_specs:true,include_serial:false,confirmed:false,request_id:randomUUID()}));
  assert.throws(()=>assetQuery({page:'1001'}));
});
test('performed maintenance uses the explicit UTC+7 business day, never tomorrow',()=>{
  assert.equal(maintenanceToday(new Date('2026-12-04T16:59:00Z')),'2026-12-04');assert.equal(maintenanceToday(new Date('2026-12-04T17:00:00Z')),'2026-12-05');
  const input={performed_on:'2026-12-05',outcome:'PASS',visibility:'INTERNAL',summary:'Retested after cleaning.',next_due_on:'2026-12-06',confirmed:true,version:1,request_id:randomUUID()};
  assert.equal(maintenanceContent(input,new Date('2026-12-04T20:00:00Z')).performed_on,'2026-12-05');assert.throws(()=>maintenanceContent({...input,performed_on:'2026-12-06'},new Date('2026-12-04T20:00:00Z')));
});
test('Admin asset SQL includes all organizational assets but only their own personal devices',()=>{
  const database=knex({client:'mysql2'}),sql=visibleAssets({id:12,role:'ADMIN'},database).select('a.id').toSQL();
  assert.match(sql.sql,/ownership.*personal_owner_id/);assert.deepEqual(sql.bindings,['PERSONAL',12,'ORGANIZATION']);
  const agent=visibleAssets({id:13,role:'IT_AGENT'},database).toSQL();assert.match(agent.sql,/assignee_id.*support_unit_id.*support_unit_memberships/);assert.ok(agent.bindings.includes(13));database.destroy();
});
