import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import knex from 'knex';
import {incidentContent,incidentLink,publicIncidentUpdate,candidateQuery} from '../../src/validators/incidentValidator.js';
import {internalIncidentTickets,visibleIncidentRecords} from '../../src/repositories/incidentRepository.js';

const content=patch=>({kind:'MAJOR_INCIDENT',title:'Lab network outage',summary:'Several devices show a similar symptom.',location:'Lab A',category_id:null,it_service_id:null,owner_unit_id:null,incident_id:null,status:'OPEN',root_cause_state:'UNKNOWN',root_cause:'',workaround:'',permanent_solution:'',prevention:[],version:0,request_id:randomUUID(),...patch});
test('Incident/Problem validates evidence, real dates, bounds and explicit public disclosure',()=>{
  assert.equal(incidentContent(content({root_cause:'password=never-share'})).root_cause.includes('never-share'),false);
  assert.throws(()=>incidentContent(content({kind:'PROBLEM',status:'CLOSED',workaround:'Restarted safely'})),/Problem cần/);
  assert.throws(()=>incidentContent(content({root_cause_state:'CONFIRMED'})));
  const prevention={id:randomUUID(),action:'Verify the network change process',owner:'Network team',due_date:'2026-12-06',status:'DONE',evidence:'Change review and repeat test passed.'};
  assert.equal(incidentContent(content({kind:'PROBLEM',status:'CLOSED',root_cause_state:'CONFIRMED',root_cause:'A verified configuration regression.',permanent_solution:'Configuration corrected and retested.',prevention:[prevention]})).status,'CLOSED');
  assert.throws(()=>incidentContent(content({prevention:[{...prevention,due_date:'2026-02-30'}]})));
  assert.throws(()=>incidentContent(content({prevention:[{...prevention,evidence:''}]})));
  assert.throws(()=>incidentContent(content({prevention:Array(13).fill(prevention)})));
  assert.throws(()=>incidentLink({ticket_id:1,linked:true,version:1,request_id:randomUUID(),actor_id:99}));
  assert.throws(()=>publicIncidentUpdate({message:'Approved public text',confirmed:false,version:1,request_id:randomUUID()}));
  assert.throws(()=>candidateQuery({days:'32'}));
});
test('private incident ticket SQL requires current unit membership or legacy assignee, never shared queue/reporter scope',()=>{
  const database=knex({client:'mysql2'}),agent={id:44,role:'IT_AGENT'};
  const sql=internalIncidentTickets(agent,database).select('tickets.id').toSQL();
  assert.match(sql.sql,/routing_status.*is not null/);assert.match(sql.sql,/unit.*is_active/);assert.match(sql.sql,/not `tickets`\.`reporter_id` = \?/);assert.match(sql.sql,/routing_status.*is null.*assignee_id/);
  assert.ok(!sql.sql.includes('or `reporter_id`'));
  assert.match(visibleIncidentRecords({id:7,role:'END_USER'},database).toSQL().sql,/1=0/);
  assert.match(visibleIncidentRecords(agent,database).toSQL().sql,/owner_unit_id.*is null.*owner_id/);
  database.destroy();
});
