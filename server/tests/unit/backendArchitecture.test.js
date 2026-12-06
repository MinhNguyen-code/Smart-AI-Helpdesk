import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppError, fail, routingError } from '../../src/errors/AppError.js';
import { detectImageMimeType, sanitizeAttachmentFilename } from '../../src/utils/imageSignature.js';
import { resolveDateRange } from '../../src/utils/dateRange.js';
import { validateCreateUser, validateUpdateUser } from '../../src/validators/userValidator.js';
import { validateRuleInput, validateSlaPolicyInput } from '../../src/validators/ruleValidator.js';
import {
  validateAssignTicketInput,
  validateCreateCommentInput,
  validateCreateTicketInput,
  validateTicketRoutingStatusFilter,
  validateTicketStatusFilter,
  validateUploadedImageFile,
  validateVersionedTicketInput,
} from '../../src/validators/ticketValidator.js';
import {
  validateAvailabilityInput,
  validateManualTicketRouteInput,
  validateRoutingSettingsInput,
  validateRoutingSettingsVersion,
} from '../../src/validators/routingValidator.js';
import { validateNotificationId } from '../../src/validators/notificationValidator.js';
import { createReadinessEvaluator } from '../../src/services/systemService.js';
import { requireAuth, requireRole } from '../../src/middleware/authMiddleware.js';
import { errorHandler, notFoundHandler } from '../../src/middleware/errorHandler.js';
import { getCurrentUser, handleGoogleCallback } from '../../src/controllers/authController.js';
import { createNotifications } from '../../src/services/notificationService.js';
import { presentUser } from '../../src/services/userService.js';
import { presentRule } from '../../src/services/ruleService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverSrcDir = path.resolve(__dirname, '../../src');

test('AppError, fail, and routingError preserve HTTP statusCode and machine code', () => {
  const err = new AppError(409, 'Conflict detected', 'STALE_VERSION');
  assert.equal(err.statusCode, 409);
  assert.equal(err.code, 'STALE_VERSION');
  assert.equal(err.message, 'Conflict detected');
  assert.throws(() => fail(400, 'Bad input', 'INVALID_INPUT'), {
    statusCode: 400,
    code: 'INVALID_INPUT',
    message: 'Bad input',
  });
  const rErr = routingError(403, 'ADMIN_REQUIRED', 'Admin only');
  assert.equal(rErr.statusCode, 403);
  assert.equal(rErr.code, 'ADMIN_REQUIRED');
});

test('Image magic-byte detector and filename sanitizer reject spoofed or traversal inputs', () => {
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
  const jpeg = Buffer.from([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1]);
  const webp = Buffer.from('RIFF\x00\x00\x00\x00WEBPVP8 ', 'binary');
  assert.equal(detectImageMimeType(png), 'image/png');
  assert.equal(detectImageMimeType(jpeg), 'image/jpeg');
  assert.equal(detectImageMimeType(webp), 'image/webp');
  assert.equal(detectImageMimeType(Buffer.from('plain text fake image')), null);

  assert.equal(sanitizeAttachmentFilename('../../etc/passwd\x00.png'), 'passwd.png');
  assert.equal(sanitizeAttachmentFilename(''), 'image');

  assert.doesNotThrow(() =>
    validateUploadedImageFile({ buffer: png, mimetype: 'image/png', originalname: 'screen.png' })
  );
  assert.throws(
    () => validateUploadedImageFile({ buffer: png, mimetype: 'image/jpeg', originalname: 'spoof.jpg' }),
    { statusCode: 400 }
  );
});

test('Extracted validators enforce domain constraints before database access', () => {
  assert.deepEqual(validateCreateUser({ email: '  Agent@Example.com ', role: 'IT_AGENT' }), {
    email: 'agent@example.com',
    role: 'IT_AGENT',
  });
  assert.throws(() => validateCreateUser({ email: 'bad-email', role: 'IT_AGENT' }), { statusCode: 400 });
  assert.throws(() => validateUpdateUser('1', { role: 'ADMIN', is_active: false }, 1), { statusCode: 400 });

  assert.deepEqual(
    validateRuleInput({ keyword: '  Server Sập ', priority: 'P1', is_active: true }),
    { keyword: 'Server Sập', normalized_keyword: 'server sap', priority: 'P1', is_active: true }
  );
  assert.throws(() => validateSlaPolicyInput('P1', { response_minutes: 30, resolution_minutes: 15, is_active: true }), {
    statusCode: 400,
  });

  assert.deepEqual(
    validateCreateTicketInput(
      { title: ' Mất kết nối ', description: ' Chi tiết ', impact: 'department', category_id: 2 },
      false
    ),
    { title: 'Mất kết nối', description: 'Chi tiết', impact: 'department', category_id: 2 }
  );
  assert.throws(
    () =>
      validateCreateTicketInput(
        { title: 'Mất kết nối', description: 'Chi tiết', impact: 'department', category_id: null },
        false
      ),
    { statusCode: 400 }
  );

  assert.equal(validateTicketStatusFilter('OPEN'), 'OPEN');
  assert.throws(() => validateTicketStatusFilter('CLOSED'), { statusCode: 400 });
  assert.throws(() => validateTicketRoutingStatusFilter('ASSIGNED', false), { statusCode: 400 });

  assert.deepEqual(validateCreateCommentInput({ message: ' Đã kiểm tra ', visibility: 'internal' }), {
    message: 'Đã kiểm tra',
    visibility: 'internal',
  });
  assert.deepEqual(validateAssignTicketInput({ assignee_id: 4, version: 2 }), {
    assigneeId: 4,
    version: 2,
    reason: undefined,
  });
  assert.deepEqual(validateVersionedTicketInput({ version: 3, status: 'IN_PROGRESS' }), {
    version: 3,
    status: 'IN_PROGRESS',
  });
  assert.equal(validateNotificationId('12'), 12);
  assert.throws(() => validateNotificationId('0'), { statusCode: 400 });

  const range = resolveDateRange({ startDate: '2026-11-01', endDate: '2026-11-07' });
  assert.deepEqual(range, { start: '2026-11-01', endExclusive: '2026-11-08' });
  assert.throws(() => resolveDateRange({ startDate: '2026-11-10', endDate: '2026-11-01' }), {
    statusCode: 400,
  });
});

test('Routing validators reject stale versions, invalid unit codes, and missing reroute reasons', () => {
  assert.throws(() => validateRoutingSettingsVersion({ version: 2 }, 1), {
    statusCode: 409,
    code: 'STALE_VERSION',
  });
  assert.throws(
    () =>
      validateRoutingSettingsInput({
        auto_assign: true,
        max_open_per_agent: 10,
        units: [{ code: 'bad-code', name: 'Net', is_active: true, members: [] }],
        routes: [],
      }),
    { statusCode: 400, code: 'INVALID_INPUT' }
  );
  assert.throws(
    () => validateAvailabilityInput({ role: 'END_USER' }, { unit_id: 1, is_available: true }),
    { statusCode: 403, code: 'AGENT_REQUIRED' }
  );
  assert.deepEqual(
    validateManualTicketRouteInput('5', { unit_id: 2, version: 1, reason: '  Đổi nhóm xử lý  ', assignee_id: null }),
    { ticketId: 5, unit_id: 2, version: 1, reason: 'Đổi nhóm xử lý', assignee_id: null }
  );
});

test('System readiness evaluator logs transitions without Express coupling', async () => {
  const logs = [];
  let state = { connected: false, isTargetVerified: false, code: 'ECONNREFUSED' };
  const evaluator = createReadinessEvaluator(
    async () => state,
    {
      warn: msg => logs.push(JSON.parse(msg)),
      info: msg => logs.push(JSON.parse(msg)),
    }
  );
  assert.deepEqual(evaluator.getLiveness(), { statusCode: 200, body: { status: 'UP' } });
  const down = await evaluator.evaluateReadiness();
  assert.equal(down.statusCode, 503);
  state = { connected: true, isTargetVerified: true, routingReady: true };
  const up = await evaluator.evaluateReadiness();
  assert.equal(up.statusCode, 200);
  assert.deepEqual(logs.map(entry => entry.event), ['readiness_failed', 'readiness_recovered']);
});

test('Services, policies, and repositories remain independent of Express HTTP framework', async () => {
  for (const folder of ['services', 'policies', 'repositories', 'validators']) {
    const dir = path.join(serverSrcDir, folder);
    const files = (await readdir(dir)).filter(file => file.endsWith('.js'));
    assert.ok(files.length > 0, `Expected modules in ${folder}`);
    for (const file of files) {
      const source = await readFile(path.join(dir, file), 'utf8');
      assert.doesNotMatch(
        source,
        /from\s+['"]express['"]/,
        `${folder}/${file} must not import express`
      );
    }
  }
});

function createMockRes() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('Auth middleware, error handler, and auth controller preserve HTTP contracts', async () => {
  const unauthRes = createMockRes();
  let nextCalled = false;
  requireAuth({ session: {} }, unauthRes, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(unauthRes.statusCode, 401);
  assert.equal(unauthRes.body.error.code, 'UNAUTHENTICATED');

  const forbiddenRes = createMockRes();
  await requireRole('ADMIN')({ session: { user: { id: 2, role: 'ADMIN' } }, user: { id: 2, role: 'END_USER' } }, forbiddenRes, () => {
    nextCalled = true;
  });
  assert.equal(forbiddenRes.statusCode, 403);
  assert.equal(forbiddenRes.body.error.code, 'FORBIDDEN');

  const notFoundRes = createMockRes();
  notFoundHandler({ method: 'GET', path: '/api/v1/missing' }, notFoundRes);
  assert.equal(notFoundRes.statusCode, 404);
  assert.equal(notFoundRes.body.error.code, 'ROUTE_NOT_FOUND');

  const clientErrRes = createMockRes();
  errorHandler(new AppError(409, 'Ticket changed', 'STALE_VERSION'), { method: 'PATCH' }, clientErrRes, () => {});
  assert.equal(clientErrRes.statusCode, 409);
  assert.equal(clientErrRes.body.error.code, 'STALE_VERSION');
  assert.equal(clientErrRes.body.error.message, 'Ticket changed');

  const meRes = createMockRes();
  await getCurrentUser({ session: {} }, meRes, err => {
    throw err;
  });
  assert.equal(meRes.statusCode, 401);

  const callbackRes = createMockRes();
  await handleGoogleCallback(
    {
      originalUrl: '/api/v1/auth/google/callback?code=bad&state=bad',
      session: { save(cb) { cb(); } },
    },
    callbackRes
  );
  assert.equal(callbackRes.statusCode, 401);
  assert.equal(callbackRes.body.error.code, 'LOGIN_REJECTED');
});

test('Notification service pairs notification and email_outbox rows inside the active transaction and presenters strip internal fields', async () => {
  const insertedNotifications = [];
  const insertedOutbox = [];
  const fakeTrx = table => ({
    async insert(row) {
      if (table === 'notifications') {
        insertedNotifications.push(row);
        return [100 + insertedNotifications.length];
      }
      if (table === 'email_outbox') {
        insertedOutbox.push(row);
        return [200 + insertedOutbox.length];
      }
      throw new Error(`Unexpected table ${table}`);
    },
  });

  const ids = await createNotifications(fakeTrx, [
    { recipient_id: 2, ticket_id: 10, notification_type: 'TICKET_CREATED', title: 'New', message: 'M1', deduplication_key: 'k1' },
    { recipient_id: 3, ticket_id: 10, notification_type: 'TICKET_CREATED', title: 'New', message: 'M2', deduplication_key: 'k2' },
  ]);
  assert.deepEqual(ids, [101, 102]);
  assert.equal(insertedNotifications.length, 2);
  assert.equal(insertedOutbox.length, 2);
  assert.deepEqual(insertedOutbox.map(r => r.notification_id), [101, 102]);

  assert.deepEqual(
    presentUser({
      id: 1,
      email: 'admin@example.com',
      full_name: 'Admin',
      role: 'ADMIN',
      is_active: 1,
      google_sub: 'google-sub-123',
    }),
    {
      id: 1,
      email: 'admin@example.com',
      full_name: 'Admin',
      role: 'ADMIN',
      is_active: true,
      google_linked: true,
    }
  );

  assert.deepEqual(
    presentRule({
      id: 5,
      keyword: 'mất mạng',
      normalized_keyword: 'mat mang',
      priority: 'P1',
      is_active: true,
      created_at: '2026-11-10',
      updated_at: '2026-11-10',
    }),
    {
      id: 5,
      keyword: 'mất mạng',
      priority: 'P1',
      is_active: true,
      created_at: '2026-11-10',
      updated_at: '2026-11-10',
    }
  );
});


