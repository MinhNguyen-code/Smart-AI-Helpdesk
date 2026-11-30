import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';

// Opt in only after authorizing fixture writes in the isolated MySQL test schema.
test('PR #2 hides internal comment history in the real MySQL ticket route', {
  skip: process.env.RUN_PR2_PRIVACY_DB !== '1',
}, async () => {
  process.env.NODE_ENV = 'test';
  const [{ db }, { assertIdentity }, { default: ticketRoutes }, { errorHandler }] = await Promise.all([
    import('../../src/db/index.js'),
    import('../../src/db/targetPolicy.js'),
    import('../../src/modules/ticketRoutes.js'),
    import('../../src/middleware/errorHandler.js'),
  ]);
  const token = randomUUID().replaceAll('-', '');
  const users = [];
  let ticketId;
  let baseline;
  const counts = async () => {
    const result = {};
    for (const table of ['users', 'tickets', 'ticket_comments', 'ticket_history']) {
      result[table] = Number((await db(table).count('* as count').first()).count);
    }
    return result;
  };
  const addUser = async role => {
    const email = `pr2-privacy-${token}-${role.toLowerCase()}-${users.length}@example.invalid`;
    const [id] = await db('users').insert({ email, full_name: 'PR2 test fixture', role, is_active: true });
    users.push({ id, email });
    return id;
  };
  const asUser = id => {
    // The session is injected only into this isolated test app. Production OIDC is not bypassed.
    const app = express();
    app.use((req, res, next) => { req.session = { user: { id } }; next(); });
    app.use('/api/v1', ticketRoutes);
    app.use(errorHandler);
    return app;
  };

  try {
    const [identity] = await db.raw('SELECT DATABASE() AS selected_database, CURRENT_USER() AS matched_account');
    assertIdentity('test', 'runtime', identity[0]);
    baseline = await counts();
    const reporterId = await addUser('END_USER');
    const strangerId = await addUser('END_USER');
    const agentId = await addUser('IT_AGENT');
    const adminId = await addUser('ADMIN');
    const [createdTicketId] = await db('tickets').insert({
      ticket_code: token, reporter_id: reporterId, title: 'PR2 privacy fixture',
      description: 'Synthetic ticket for history visibility', impact: 'individual', priority: 'P3',
    });
    ticketId = createdTicketId;
    const [publicId] = await db('ticket_comments').insert({
      ticket_id: ticketId, author_id: agentId, message: 'Public fixture reply', visibility: 'public',
    });
    const [internalId] = await db('ticket_comments').insert({
      ticket_id: ticketId, author_id: agentId, message: 'Private fixture note', visibility: 'internal',
    });
    await db('ticket_history').insert([
      { ticket_id: ticketId, actor_id: agentId, event_type: 'COMMENT_ADDED', new_value: String(publicId) },
      { ticket_id: ticketId, actor_id: agentId, event_type: 'COMMENT_ADDED', new_value: String(internalId) },
      { ticket_id: ticketId, actor_id: agentId, event_type: 'COMMENT_ADDED', new_value: '999999999' },
    ]);

    const detail = async id => request(asUser(id)).get(`/api/v1/tickets/${ticketId}`);
    const reporter = await detail(reporterId);
    assert.equal(reporter.status, 200);
    assert.deepEqual(reporter.body.comments.map(row => row.id), [publicId]);
    assert.deepEqual(reporter.body.history.map(row => row.new_value), [String(publicId)]);
    const publicComments = await request(asUser(reporterId)).get(`/api/v1/tickets/${ticketId}/comments`);
    assert.equal(publicComments.status, 200);
    assert.deepEqual(publicComments.body.map(row => row.id), [publicId]);
    assert.equal((await detail(strangerId)).status, 404);
    for (const staffId of [agentId, adminId]) {
      const staff = await detail(staffId);
      assert.equal(staff.status, 200);
      assert.deepEqual(staff.body.comments.map(row => row.id), [publicId, internalId]);
      assert.deepEqual(staff.body.history.map(row => row.new_value),
        [String(publicId), String(internalId), '999999999']);
    }
  } finally {
    try {
      if (ticketId) await db('tickets').where({ id: ticketId, ticket_code: token }).delete();
      for (const user of users.reverse()) await db('users').where(user).delete();
      if (baseline) assert.deepEqual(await counts(), baseline);
    } finally { await db.destroy(); }
  }
});
