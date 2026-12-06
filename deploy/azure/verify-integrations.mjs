// Safe read-only production probe: never prints credentials, provider reply or account emails.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const root = process.env.SIHDESK_VERIFY_RELEASE || '/opt/sihdesk/current';
const { default: config } = await import(pathToFileURL(`${root}/server/src/config/index.js`));
const { db } = await import(pathToFileURL(`${root}/server/src/db/index.js`));
const { assertIdentity } = await import(pathToFileURL(`${root}/server/src/db/targetPolicy.js`));
try {
  assert.ok(config.google.clientId && config.google.clientSecret);
  assert.equal(config.google.callbackUrl, 'https://sihdesk.tech/api/v1/auth/google/callback');
  const [rows] = await db.raw('SELECT DATABASE() AS selected_database, CURRENT_USER() AS matched_account');
  assertIdentity('production', 'runtime', rows[0]);
  console.log('PASS OAuth variables/callback and exact production runtime database identity');
  assert.ok(config.gemini.apiKey);
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.gemini.model)}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.gemini.apiKey },
    body: JSON.stringify({ contents: [{ parts: [{ text: 'Give one safe Wi-Fi troubleshooting step. Do not request credentials.' }] }], generationConfig: { maxOutputTokens: 100 } }),
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => ({}));
  const answered = response.ok && Boolean(body?.candidates?.[0]?.content?.parts?.some(part => part.text));
  const unsupported = body?.error?.status === 'FAILED_PRECONDITION' && /location.*not supported/i.test(body?.error?.message || '');
  console.log(JSON.stringify({ check: 'gemini_real_generation', model: config.gemini.model, status: response.status, answered,
    result: answered ? 'AVAILABLE' : unsupported ? 'REGION_UNSUPPORTED' : 'UNAVAILABLE' }));
  if (!answered) process.exitCode = 2;
} catch (error) {
  console.error(JSON.stringify({ check: 'integration_verification', passed: false, type: error.name,
    code: /^[A-Z0-9_]+$/.test(error.code || '') ? error.code : 'VERIFICATION_FAILED' }));
  process.exitCode = 1;
} finally { await db.destroy(); }
