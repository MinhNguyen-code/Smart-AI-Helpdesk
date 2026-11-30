import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import knex from 'knex';
import { createDatabaseConfig, validateDatabaseConfig } from '../../../knexfile.js';
import { assertIdentity } from '../../src/db/targetPolicy.js';
import { createTicketWorkflow } from '../../src/modules/ticketWorkflow/ticketWorkflowService.js';
import { workflowHistoryQuery } from '../../src/modules/ticketWorkflow/ticketWorkflowRead.js';

// Set only after explicit approval to write fixtures in the isolated test database.
const mode = process.env.RUN_TICKET_WORKFLOW_DB;
test('MySQL serializes claims and persists versioned workflow, audit and outbox atomically', {
  skip: !['compatible', 'five-states'].includes(mode),
}, async () => {
  const fiveStates = mode === 'five-states';
  const cfg = createDatabaseConfig('test', 'runtime');
  validateDatabaseConfig('test', 'runtime', cfg);
  const db = knex(cfg);
  const users = [];
  let ticketId;
  try {
    const [identities] = await db.raw('SELECT DATABASE() AS selected_database, CURRENT_USER() AS matched_account');
    assertIdentity('test', 'runtime', identities[0]);
    if (fiveStates) assert.equal(await db.schema.hasColumn('tickets', 'closed_at'), true);
    const fixture = async role => {
      const [id] = await db('users').insert({ role, email: `${randomUUID()}@example.invalid`, full_name: 'Workflow test fixture' });
      users.push(id);
      return id;
    };
    const reporterId = await fixture('END_USER');
    const agentA = await fixture('IT_AGENT');
    const agentB = await fixture('IT_AGENT');
    const now = new Date('2026-11-18T07:00:00Z');
    const deadline = new Date('2026-11-18T08:00:00Z');
    [ticketId] = await db('tickets').insert({ ticket_code: randomUUID().replaceAll('-', ''), title: 'Workflow fixture',
      description: 'Ticket workflow integration test', reporter_id: reporterId, impact: 'individual',
      response_deadline_at: deadline, resolution_deadline_at: deadline });
    const mutate = createTicketWorkflow(db, { fiveStates, clock: () => now });
    const execute = (actorId, version, operation, input) => mutate({ ticketId, actorId, version, operation, input });
    const claims = await Promise.allSettled([agentA, agentB].map(id => execute(id, 1, 'assign', { assignee_id: id })));
    assert.equal(claims.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(claims.find(result => result.status === 'rejected').reason.statusCode, 404);
    const agentId = claims.find(result => result.status === 'fulfilled').value.ticket.assignee_id;
    const otherId = agentId === agentA ? agentB : agentA;
    await assert.rejects(execute(otherId, 2, 'status', { status: 'IN_PROGRESS' }), { code: 'TICKET_NOT_FOUND' });
    await assert.rejects(execute(agentId, 1, 'acknowledge', {}), { code: 'STALE_VERSION', statusCode: 409 });
    await db('users').where('id', agentId).update({ is_active: false });
    await assert.rejects(execute(agentId, 2, 'acknowledge', {}), { code: 'ACCOUNT_INACTIVE' });
    await db('users').where('id', agentId).update({ is_active: true, role: 'END_USER' });
    await assert.rejects(execute(agentId, 2, 'acknowledge', {}), { code: 'TICKET_NOT_FOUND' });
    await db('users').where('id', agentId).update({ role: 'IT_AGENT' });
    const ack = await execute(agentId, 2, 'acknowledge', {});
    assert.equal(ack.ticket.first_response_at, null);
    assert.ok(ack.ticket.acknowledged_at);
    await execute(agentId, 3, 'status', { status: 'IN_PROGRESS' });
    const note = await execute(agentId, 4, 'comment', { message: 'Private', visibility: 'internal' });
    const reporter = await db('users').where('id', reporterId).first();
    const history = await workflowHistoryQuery(db, note.ticket, reporter);
    assert.ok(!history.some(event => String(event.new_value) === String(note.comment.id) && event.event_type === 'COMMENT_ADDED'));
    let version = 5;
    if (fiveStates) {
      await execute(agentId, version++, 'status', { status: 'PENDING_USER', message: 'Which device is affected?' });
      const reply = await execute(reporterId, version++, 'comment', { message: 'My work laptop' });
      assert.equal(reply.ticket.status, 'IN_PROGRESS');
    }
    await assert.rejects(execute(agentId, version, 'status', { status: 'RESOLVED' }), { code: 'INVALID_INPUT' });
    await execute(agentId, version++, 'status', { status: 'RESOLVED', message: 'Updated configuration' });
    if (fiveStates) {
      await assert.rejects(execute(agentId, version, 'status', { status: 'CLOSED' }), { code: 'ACTION_FORBIDDEN' });
      await execute(reporterId, version++, 'status', { status: 'IN_PROGRESS', reason: 'The issue recurred' });
      await execute(agentId, version++, 'status', { status: 'RESOLVED', message: 'Replaced the adapter' });
      await execute(reporterId, version++, 'status', { status: 'CLOSED' });
      await assert.rejects(execute(reporterId, version, 'comment', { message: 'Late reply' }), { code: 'INVALID_TICKET_STATE' });
    }
    const persisted = await db('tickets').where('id', ticketId).first();
    assert.equal(persisted.version, version);
    assert.equal(persisted.resolved_at.toISOString(), now.toISOString());
    assert.equal(persisted.resolution_deadline_at.toISOString(), deadline.toISOString());
    if (fiveStates) assert.ok(persisted.closed_at);
    const audit = await db('audit_logs').where({ entity_type: 'ticket', entity_id: String(ticketId) });
    const auditData = audit.map(row => typeof row.safe_metadata === 'string' ? JSON.parse(row.safe_metadata) : row.safe_metadata);
    assert.deepEqual([...new Set(auditData.map(row => row.version))].sort((a, b) => a - b),
      Array.from({ length: version - 1 }, (_, index) => index + 2));
    const notices = await db('notifications').where('ticket_id', ticketId);
    assert.equal(notices.filter(row => row.notification_type === 'ASSIGNED').length, 1);
    assert.equal(notices.find(row => row.notification_type === 'ASSIGNED').recipient_id, agentId);
    assert.ok(notices.filter(row => row.notification_type === 'RESOLVED').every(row => row.recipient_id === reporterId));
    assert.equal(new Set(notices.map(row => row.deduplication_key)).size, notices.length);
    assert.equal((await db('email_outbox').whereIn('notification_id', notices.map(row => row.id))).length, notices.length);
  } finally {
    try {
      if (ticketId) await db.transaction(async trx => {
        await trx('notifications').where('ticket_id', ticketId).del();
        await trx('audit_logs').where({ entity_type: 'ticket', entity_id: String(ticketId) }).del();
        await trx('tickets').where('id', ticketId).del();
      });
      if (users.length) await db('users').whereIn('id', users).del();
    } finally { await db.destroy(); }
  }
});
