import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedActions, canViewTicket } from '../../src/modules/ticketWorkflow/ticketWorkflowPolicy.js';
import { planTicketMutation } from '../../src/modules/ticketWorkflow/ticketStateMachine.js';
import { canReadInternal, presentWorkflowTicket } from '../../src/modules/ticketWorkflow/ticketWorkflowRead.js';
import { versionedNotificationRows } from '../../src/modules/ticketWorkflow/ticketWorkflowService.js';

const user = (id, role, is_active = 1) => ({ id, role, is_active });
const reporter = user(1, 'END_USER');
const assignee = user(2, 'IT_AGENT');
const agent = user(3, 'IT_AGENT');
const admin = user(4, 'ADMIN');
const stranger = user(5, 'END_USER');
const ticket = (status = 'OPEN', fields = {}) => ({
  id: 11, ticket_code: 'INC-11', status, reporter_id: reporter.id, assignee_id: assignee.id, version: 3, ...fields,
});
const fiveStates = { fiveStates: true };
const now = new Date('2026-11-18T07:30:00Z');
const plan = (actor, row, operation, input, opts = fiveStates) => planTicketMutation(actor, row, operation, input, opts, now);

test('visibility and operations follow reporter/current assignee, the queue, and active role', () => {
  assert.equal(canViewTicket(stranger, ticket()), false);
  assert.equal(canViewTicket(agent, ticket()), false);
  assert.equal(canViewTicket(agent, ticket('OPEN', { assignee_id: null })), true);
  assert.deepEqual(allowedActions(agent, ticket('OPEN', { assignee_id: null })), ['claim']);
  assert.deepEqual(allowedActions({ ...assignee, is_active: 0 }, ticket()), []);
  assert.deepEqual(allowedActions({ ...assignee, role: 'END_USER' }, ticket()), []);
  assert.throws(() => plan(agent, ticket(), 'assign', { assignee_id: agent.id }), { code: 'ACTION_FORBIDDEN' });
  assert.throws(() => plan(agent, ticket(), 'status', { status: 'IN_PROGRESS' }), { code: 'ACTION_FORBIDDEN' });
  assert.throws(() => plan(reporter, ticket(), 'comment', { message: 'Staff only', visibility: 'internal' }), { code: 'ACTION_FORBIDDEN' });
  assert.ok(allowedActions(admin, ticket()).includes('assign'));
  assert.ok(!allowedActions(assignee, ticket()).includes('assign'));
});

test('three-state mode validates required resolution text and excludes waiting/closure/reopen', () => {
  assert.throws(() => plan(assignee, ticket(), 'status', { status: 'RESOLVED' }, {}), { code: 'INVALID_TRANSITION' });
  assert.throws(() => plan(assignee, ticket('IN_PROGRESS'), 'status', { status: 'RESOLVED' }, {}), { code: 'INVALID_INPUT' });
  assert.throws(() => plan(assignee, ticket('IN_PROGRESS'), 'status', { status: 'PENDING_USER' }, {}), { code: 'INVALID_TRANSITION' });
  assert.throws(() => plan(reporter, ticket('RESOLVED'), 'status', { status: 'CLOSED' }, {}), { code: 'INVALID_TRANSITION' });
  assert.equal(plan(assignee, ticket(), 'status', { status: 'IN_PROGRESS' }, {}).changes.status, 'IN_PROGRESS');
});

test('waiting, reporter reply, resolution, reopen, repeat resolution, and closure preserve SLA evidence', () => {
  let row = ticket('IN_PROGRESS', { response_deadline_at: 'original response', resolution_deadline_at: 'original resolution' });
  const request = plan(assignee, row, 'status', { status: 'PENDING_USER', message: 'Please provide the error message' });
  assert.equal(request.comment.visibility, 'public');
  assert.deepEqual(request.changes, { first_response_at: now, status: 'PENDING_USER' });
  row = { ...row, ...request.changes };
  const reply = plan(reporter, row, 'comment', { message: 'Device cannot connect' });
  assert.deepEqual(reply.changes, { status: 'IN_PROGRESS' });
  assert.equal(reply.history[0].event_type, 'WORK_RESUMED');
  assert.deepEqual(reply.notice.recipients, [assignee.id]);
  const resolved = plan(assignee, { ...row, ...reply.changes }, 'status', { status: 'RESOLVED', message: 'Updated Wi-Fi configuration' });
  assert.deepEqual(resolved.changes, { status: 'RESOLVED', resolved_at: now });
  row = { ...row, ...reply.changes, ...resolved.changes };
  for (const other of [admin, assignee, stranger]) {
    assert.throws(() => plan(other, row, 'status', { status: 'CLOSED' }), { code: 'ACTION_FORBIDDEN' });
  }
  assert.throws(() => plan(reporter, row, 'status', { status: 'IN_PROGRESS', reason: ' ' }), { code: 'INVALID_INPUT' });
  const reopened = plan(reporter, row, 'status', { status: 'IN_PROGRESS', reason: 'It happened again' });
  assert.deepEqual(reopened.changes, { status: 'IN_PROGRESS' });
  const resolvedAgain = plan(assignee, { ...row, ...reopened.changes }, 'status', { status: 'RESOLVED', message: 'Replaced the device' });
  assert.deepEqual(resolvedAgain.changes, { status: 'RESOLVED' });
  const closed = plan(reporter, row, 'status', { status: 'CLOSED' });
  assert.deepEqual(closed.changes, { closed_at: now, status: 'CLOSED' });
  assert.deepEqual(allowedActions(admin, { ...row, ...closed.changes }, fiveStates), []);
  for (const operation of ['status', 'acknowledge', 'assign', 'attach', 'comment']) {
    assert.throws(() => plan(admin, { ...row, ...closed.changes }, operation, {}), { code: 'INVALID_TICKET_STATE' });
  }
});

test('ACK, private note, and admin intervention preserve separate effects and evidence', () => {
  assert.deepEqual(plan(assignee, ticket(), 'acknowledge', {}).changes, { acknowledged_at: now });
  const note = plan(assignee, ticket(), 'comment', { visibility: 'internal', message: 'Internal diagnostic note' });
  assert.deepEqual(note.changes, {});
  assert.equal(note.notice, undefined);
  assert.throws(() => plan(admin, ticket(), 'status', { status: 'IN_PROGRESS' }), { code: 'INVALID_INPUT' });
  assert.equal(plan(admin, ticket(), 'status', { status: 'IN_PROGRESS', override_reason: 'Agent unavailable' }).reason, 'Agent unavailable');
  assert.throws(() => plan(admin, ticket(), 'assign', { assignee_id: agent.id }), { code: 'INVALID_INPUT' });
  assert.equal(plan(admin, ticket(), 'assign', { assignee_id: agent.id, reason: 'Coverage handoff' }).history[0].old_value, '2');
});

test('reporters and unassigned agents do not receive protected detail fields', () => {
  const row = ticket('OPEN', { assignee_id: null, priority_evidence: { internal: 'secret rule' } });
  assert.equal(canReadInternal(reporter, row), false);
  assert.equal(canReadInternal(agent, row), false);
  assert.equal(canReadInternal(assignee, ticket()), true);
  assert.equal(canReadInternal(admin, row), true);
  assert.equal(Object.hasOwn(presentWorkflowTicket(reporter, row), 'priority_evidence'), false);
  const rows = versionedNotificationRows(ticket(), 8, { type: 'RESOLVED' }, [1, 1]);
  assert.deepEqual(rows.map(row => row.deduplication_key), ['workflow:11:8:RESOLVED:1']);
  assert.equal(rows[0].message, 'Ticket INC-11');
});
