import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import path from 'node:path';
import request from 'supertest';
import app from '../../src/app.js';
import config from '../../src/config/index.js';
import { db } from '../../src/db/index.js';
import { authorizeVerifiedGoogleIdentity } from '../../src/services/authService.js';
import { reviewAccessRequest } from '../../src/services/accessRequestService.js';
import { getChatChannelMessages, sendChatMessage, markChatRead, getChatConversations } from '../../src/services/chatService.js';
import { loadCopilotContext } from '../../src/services/copilotContextService.js';
import { updateUserRoleAndStatus } from '../../src/services/userService.js';
import { openConversation } from '../../src/services/conversationService.js';

const enabled = process.env.RUN_IMPROVEMENT_INTEGRATION === '1';
test('Production improvements on an isolated MySQL instance', { skip: !enabled }, async t => {
  t.after(() => db.destroy());
  assert.equal(config.nodeEnv, 'test'); assert.equal(config.db.name, 'smart_it_helpdesk_new_test');
  assert.equal(config.db.port, 13307); assert.equal(config.db.user, 'sih_new_test');
  const [[identity]] = await db.raw('SELECT @@datadir AS dir, @@port AS port, DATABASE() AS db');
  assert.equal(identity.port, 13307); assert.equal(identity.db, config.db.name);
  const expectedDir = path.resolve(process.env.ISOLATED_IMPROVEMENT_DATADIR);
  assert.equal(path.resolve(identity.dir).toLowerCase(), expectedDir.toLowerCase());
  assert.ok(expectedDir.toLowerCase().startsWith(path.resolve('work/production-improvements/mysql-').toLowerCase()));
  const tag = randomUUID();
  async function user(role, name = role) {
    const [id] = await db('users').insert({ email: `${tag}-${randomUUID()}@example.invalid`, full_name: name, role, is_active: true });
    return { id, role };
  }
  const admin = await user('ADMIN'); const agent = await user('IT_AGENT');
  const end = await user('END_USER'); const other = await user('END_USER');
  async function cookie(sessionData) {
    const sid = randomUUID();
    await db('sessions').insert({ session_id: sid, expires: Date.now() + 3600000,
      data: JSON.stringify({ cookie: { originalMaxAge: 3600000, expires: new Date(Date.now() + 3600000), httpOnly: true, path: '/' }, csrfToken: tag, ...sessionData }) });
    const signed = `${sid}.${createHmac('sha256', config.session.secret).update(sid).digest('base64').replace(/=+$/, '')}`;
    return `${config.session.name}=${encodeURIComponent(`s:${signed}`)}`;
  }
  const claims = { email: `${tag}@example.invalid`, sub: `verified-test-${tag}`, email_verified: true, name: 'New requester' };
  let pending;
  await t.test('verified new identity creates exactly one pending request and zero users; concurrent callbacks deduplicate', async () => {
    const results = await Promise.all(Array.from({ length: 3 }, () => authorizeVerifiedGoogleIdentity(claims, db)));
    pending = results[0]; assert.ok(pending.pendingAccess);
    assert.ok(results.every(item => item.requestId === pending.requestId));
    assert.equal(Number((await db('users').where({ email: claims.email }).count('* as n').first()).n), 0);
    await assert.rejects(authorizeVerifiedGoogleIdentity({ ...claims, email_verified: false }, db), { code: 'IDENTITY_NOT_VERIFIED' });
  });
  await t.test('pending session has status-only access and cannot enter any internal API', async () => {
    const auth = await cookie({ onboarding: { requestId: pending.requestId } });
    const status = await request(app).get('/api/v1/auth/access-status').set('Cookie', auth);
    assert.equal(status.status, 200); assert.deepEqual(status.body, { status: 'PENDING_APPROVAL' });
    for (const endpoint of ['/auth/me', '/tickets', '/chat/messages', '/chat/conversations', '/analytics/summary', '/users']) {
      const result = await request(app).get(`/api/v1${endpoint}`).set('Cookie', auth);
      assert.equal(result.status, 401, endpoint);
    }
    const ai = await request(app).post('/api/v1/copilot/ask').set('Cookie', auth).set('Origin', config.clientUrl).set('X-CSRF-Token', tag).send({ prompt: 'Lỗi mạng' });
    assert.equal(ai.status, 401);
  });
  await t.test('approval is ADMIN-only, defaults END_USER, versions decisions and audits once', async () => {
    await assert.rejects(reviewAccessRequest(agent, { id: pending.requestId, decision: 'APPROVE', version: 1 }, db), { statusCode: 403 });
    const approved = await reviewAccessRequest(admin, { id: pending.requestId, decision: 'APPROVE', version: 1 }, db);
    assert.equal(approved.status, 'APPROVED');
    const row = await authorizeVerifiedGoogleIdentity(claims, db);
    assert.equal(row.role, 'END_USER'); assert.equal(row.google_sub, claims.sub);
    await assert.rejects(reviewAccessRequest(admin, { id: pending.requestId, decision: 'APPROVE', version: 1 }, db), { statusCode: 409 });
    assert.equal(Number((await db('audit_logs').where({ entity_type: 'account_access_request', entity_id: String(pending.requestId), action: 'ACCOUNT_ACCESS_APPROVED' }).count('* as n').first()).n), 1);
  });
  await t.test('reject does not create account or reopen request; locked and mismatched identities cannot bypass policy', async () => {
    const rejectClaims = { ...claims, email: `reject-${claims.email}`, sub: `reject-${claims.sub}` };
    const p = await authorizeVerifiedGoogleIdentity(rejectClaims, db);
    await reviewAccessRequest(admin, { id: p.requestId, decision: 'REJECT', version: 1 }, db);
    assert.equal((await authorizeVerifiedGoogleIdentity(rejectClaims, db)).status, 'REJECTED');
    await db('users').where({ id: other.id }).update({ is_active: false });
    const locked = await db('users').where({ id: other.id }).first();
    await assert.rejects(authorizeVerifiedGoogleIdentity({ ...claims, email: locked.email, sub: `different-${tag}` }, db), { code: 'ACCOUNT_INACTIVE' });
    await db('users').where({ id: other.id }).update({ is_active: true });
    await assert.rejects(authorizeVerifiedGoogleIdentity({ ...claims, sub: `mismatch-${tag}` }, db), { code: 'ACCOUNT_NOT_APPROVED' });
  });
  const input = { channel: 'SUPPORT', recipient_id: agent.id, ticket_id: null, message: `private ${tag}`, client_message_id: randomUUID() };
  let message;
  await t.test('DM isolation includes ADMIN, group query excludes DMs, retries are idempotent', async () => {
    message = await sendChatMessage(end, input, db);
    assert.equal((await sendChatMessage(end, input, db)).id, message.id);
    await assert.rejects(sendChatMessage(end, { ...input, message: 'different' }, db), { statusCode: 409 });
    assert.ok((await getChatChannelMessages(agent, 'SUPPORT', db, end.id)).some(item => item.id === message.id));
    for (const viewer of [admin, other]) assert.ok(!(await getChatChannelMessages(viewer, 'SUPPORT', db, agent.id)).some(item => item.id === message.id));
    assert.ok(!(await getChatChannelMessages(end, 'SUPPORT', db)).some(item => item.id === message.id));
    await assert.rejects(getChatChannelMessages(end, 'IT_INTERNAL', db), { statusCode: 403 });
    await assert.rejects(sendChatMessage(end, { ...input, recipient_id: other.id }, db), { statusCode: 403 });
  });
  await t.test('read positions are scoped and monotonic, summary unread and receipts reflect real acknowledgements', async () => {
    let rooms = await getChatConversations(agent, db);
    assert.equal(rooms.find(item => item.peer_id === end.id).unread, 1);
    await assert.rejects(markChatRead(admin, { channel: 'SUPPORT', peerId: agent.id, messageId: message.id }, db), { statusCode: 404 });
    await markChatRead(agent, { channel: 'SUPPORT', peerId: end.id, messageId: message.id }, db);
    rooms = await getChatConversations(agent, db); assert.equal(rooms.find(item => item.peer_id === end.id).unread, 0);
    assert.equal((await getChatChannelMessages(end, 'SUPPORT', db, agent.id)).find(item => item.id === message.id).read, true);
  });
  await t.test('backend privacy, CSRF, direct API authorization, XSS text and stale session roles', async () => {
    const auth = await cookie({ user: { id: end.id, role: 'ADMIN' } });
    assert.equal((await request(app).get('/api/v1/users').set('Cookie', auth)).status, 403);
    const self = await request(app).get('/api/v1/auth/me').set('Cookie', auth);
    assert.equal(self.status, 200); assert.match(self.body.user.email, /example.invalid/);
    const people = await request(app).get('/api/v1/chat/conversations').set('Cookie', auth);
    assert.equal(people.status, 200); assert.ok(!JSON.stringify(people.body).includes('email')); assert.ok(!JSON.stringify(people.body).includes('google_sub'));
    assert.equal((await request(app).get('/api/v1/chat/colleagues').set('Cookie', auth)).status,403);
    const [ticketId]=await db('tickets').insert({ticket_code:`PRIV-${tag.slice(0,10)}`,reporter_id:end.id,assignee_id:agent.id,title:'Privacy fixture',description:'Synthetic only',priority:'P3',status:'IN_PROGRESS'});
    const conversation=await openConversation(end,{kind:'TICKET_SUPPORT',ticket_id:ticketId},db);
    const endpoint=`/api/v1/chat/conversations/${conversation.id}/messages`;
    const agentAuth=await cookie({ user: agent });
    const sentByAgent=await request(app).post(endpoint).set('Cookie',agentAuth).set('Origin',config.clientUrl).set('X-CSRF-Token',tag)
      .send({message:'Bạn cho IT biết lúc nào lỗi xuất hiện nhé.',client_message_id:randomUUID()});
    assert.equal(sentByAgent.status,201);
    const reporterView=await request(app).get(endpoint).set('Cookie',auth);
    assert.equal(reporterView.status,200);
    assert.ok(reporterView.body.items.some(row=>row.id===sentByAgent.body.id));
    assert.equal((await request(app).post(endpoint).set('Cookie', auth).send({message:'blocked',client_message_id:randomUUID()})).status, 403);
    const payload = { message: '<img src=x onerror=alert(1)> user@example.com', client_message_id: randomUUID() };
    const sent = await request(app).post(endpoint).set('Cookie', auth).set('Origin', config.clientUrl).set('X-CSRF-Token', tag).send(payload);
    assert.equal(sent.status, 201); assert.ok(!sent.body.message.includes('user@example.com'));
    const invalidRole = await request(app).post('/api/v1/copilot/ask').set('Cookie', auth).set('Origin', config.clientUrl).set('X-CSRF-Token', tag).send({ prompt: 'IT ticket', role: 'ADMIN' });
    assert.equal(invalidRole.status, 400);
  });
  await t.test('chat send rate limit prevents 21st request in one minute', async () => {
    const spammer = await user('IT_AGENT'); const auth = await cookie({ user: spammer });
    const conversation=await openConversation(spammer,{kind:'DIRECT_MESSAGE',peer_id:agent.id},db);
    for (let n = 0; n < 21; n++) {
      const result = await request(app).post(`/api/v1/chat/conversations/${conversation.id}/messages`).set('Cookie', auth).set('Origin', config.clientUrl).set('X-CSRF-Token', tag)
        .send({ message: `rate-${n}-${tag}`, client_message_id:randomUUID() });
      assert.equal(result.status, n < 20 ? 201 : 429);
    }
  });
  await t.test('AI ticket projection enforces ownership and never exposes internal comments to END_USER', async () => {
    const [id] = await db('tickets').insert({ ticket_code: `T-${tag.slice(0, 12)}`, reporter_id: end.id, assignee_id:agent.id, title: 'WiFi test issue', description: 'Contact user@example.com', priority: 'P3', status: 'OPEN' });
    await db('ticket_comments').insert([{ ticket_id: id, author_id: agent.id, visibility: 'internal', message: 'PRIVATE STAFF NOTE' }, { ticket_id: id, author_id: end.id, visibility: 'public', message: 'Visible symptom' }]);
    const own = await loadCopilotContext(end, { ticket_id: id }, db);
    assert.ok(JSON.stringify(own).includes('Visible symptom')); assert.ok(!JSON.stringify(own).includes('PRIVATE STAFF NOTE'));
    assert.ok(!JSON.stringify(own).includes('user@example.com')); assert.ok(!own.analytics);
    await assert.rejects(loadCopilotContext(other, { ticket_id: id }, db), { statusCode: 404 });
    const staff = await loadCopilotContext(agent, { ticket_id: id,include_work:true }, db); assert.ok(JSON.stringify(staff).includes('PRIVATE STAFF NOTE'));
    const report = await loadCopilotContext(admin, {prompt:'Phân tích KPI Helpdesk'}, db); assert.ok(report.analytics.summary.total >= 1);assert.ok(report.analytics.serviceMetrics);assert.equal(typeof report.analytics.serviceMetrics.reopened.tickets,'number');
    const older = await loadCopilotContext(admin, {prompt:'Phân tích KPI Helpdesk',report_start:'2000-01-01',report_end:'2000-01-02'}, db);
    assert.deepEqual(older.analytics.range,{start:'2000-01-01',endExclusive:'2000-01-03'});
    assert.equal(older.analytics.summary.total,0);
  });
  await t.test('demoted administrator cannot use a stale role to perform privileged writes', async () => {
    const second = await user('ADMIN');
    await updateUserRoleAndStatus({ id: second.id, role: 'END_USER', is_active: true }, admin.id, db);
    await assert.rejects(reviewAccessRequest(second, { id: pending.requestId, decision: 'REJECT', version: 2 }, db), { statusCode: 403 });
  });
});
