import test from 'node:test';
import assert from 'node:assert/strict';
import knex from 'knex';
import {ticketListOptions} from '../../src/validators/ticketValidator.js';
import {validateOpenConversation,validateConversationMessage,validateMessageCursor} from '../../src/validators/conversationValidator.js';
import {visibleConversations} from '../../src/repositories/conversationRepository.js';
import {buildAuthorizedTicketQuery,filterTicketList} from '../../src/repositories/ticketRepository.js';
import {csvCell} from '../../src/services/ticketViewsService.js';
const client=knex({client:'mysql2'});
test.after(()=>client.destroy());
test('conversation input rejects spoofed participants, roles and conflicting cursors',()=>{
 assert.throws(()=>validateOpenConversation({kind:'TICKET_SUPPORT',ticket_id:5,peer_id:1}),{statusCode:400});
 assert.throws(()=>validateOpenConversation({kind:'DIRECT_MESSAGE',peer_id:2,role:'ADMIN'}),{statusCode:400});
 assert.throws(()=>validateConversationMessage({message:'hello',client_message_id:'x',sender_id:1}),{statusCode:400});
 assert.throws(()=>validateMessageCursor({before_id:4,after_id:8}),{statusCode:400});
 for(const value of ['abc',0,-1,1.2])assert.throws(()=>validateMessageCursor({after_id:value}),{statusCode:400});
});
test('conversation and ticket scope query deny broad role bypasses while binding actor identity',()=>{
 const end=visibleConversations({id:7,role:'END_USER'},client).toSQL();
 assert.ok(!end.sql.includes('DIRECT_MESSAGE'));assert.ok(!end.bindings.includes('DIRECT_MESSAGE'));assert.ok(!end.bindings.includes('TEAM_CHANNEL'));
 assert.ok(end.bindings.includes('TICKET_SUPPORT'));assert.ok(end.bindings.includes(7));
 const agent=buildAuthorizedTicketQuery(client,{id:8,role:'IT_AGENT'}).toSQL();
 assert.match(agent.sql,/support_unit_memberships/);assert.match(agent.sql,/assignee_id/);assert.match(agent.sql,/is null/);
});
test('management filters validate identifiers/dates and retain authorization before filtering',()=>{
 for(const filters of [{unit_id:-1},{assignee_id:'bad'},{start_date:'2026-02-30'},{sla:'all'},{unassigned:'yes'},{completed:'yes'},{start_date:'2026-12-03',end_date:'2026-12-01'}])assert.throws(()=>ticketListOptions(filters),{statusCode:400});
 const parsed=ticketListOptions({category_id:'2',unit_id:'3',completed:'true',sort:'updated'});
 const sql=filterTicketList(buildAuthorizedTicketQuery(client,{id:7,role:'END_USER'}),parsed).toSQL();
 assert.match(sql.sql,/reporter_id/);assert.ok(sql.bindings.includes(7));assert.ok(sql.bindings.includes('CLOSED'));assert.ok(sql.bindings.includes('RESOLVED'));
});
test('CSV escapes spreadsheet formulas, delimiters and emails without including personal address columns',()=>{
 assert.equal(csvCell('=HYPERLINK("x")'),'"\'=HYPERLINK(""x"")"');
 assert.equal(csvCell('a,b'),'"a,b"');assert.equal(csvCell('line\nnext'),'"line\nnext"');
 assert.ok(!csvCell('Contact private@example.com').includes('private@example.com'));
 for(const value of ['+SUM(1,1)','  @SUM(1,1)','-2+3'])assert.match(csvCell(value),/^"'/);
});
