import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../../src/app.js';
import { db } from '../../src/db/index.js';

test('Authentication rejects requests without a verified session', async t => {
  t.after(() => db.destroy());

  await t.test('current user requires a session', async () => {
    const response = await request(app).get('/api/v1/auth/me');
    assert.equal(response.status, 401);
    assert.equal(response.body.user, undefined);
  });

  await t.test('callback without a pending OIDC transaction is rejected', async () => {
    const response = await request(app).get('/api/v1/auth/google/callback?code=invalid&state=invalid');
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'LOGIN_REJECTED');
    assert.equal(response.headers['set-cookie'], undefined);
  });

  await t.test('data reads, session reads and Google OAuth use separate quotas', async () => {
    const client = request(app);
    async function remaining(path) {
      const res = await client.get(path);
      assert.equal(res.status, 401);
      assert.match(res.headers['ratelimit-remaining'], /^\d+$/);
      return Number(res.headers['ratelimit-remaining']);
    }

    const tickets = '/api/v1/tickets';
    const session = '/api/v1/auth/me';
    const oauth = '/api/v1/auth/google/callback?code=invalid&state=invalid';
    const quota = await remaining(tickets);
    const sessionQuota = await remaining(session);
    const oauthQuota = await remaining(oauth);
    assert.equal(await remaining(tickets), quota - 1);
    assert.equal(await remaining(session), sessionQuota - 1);
    assert.equal(await remaining(oauth), oauthQuota - 1);
  });
});
