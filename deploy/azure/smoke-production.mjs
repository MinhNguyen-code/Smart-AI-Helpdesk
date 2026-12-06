import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const origin = 'https://sihdesk.tech';
for (const [path, expected] of [
  ['/login', 200], ['/api/v1/health', 200], ['/api/v1/ready', 200],
  ['/.env', 404], ['/.git/config', 404], ['/server/private-uploads/probe.txt', 404],
  ['/work/probe.json', 404], ['/knexfile.js', 404], ['/package.json', 404],
  ['/api/v1/tickets', 401], ['/api/v1/rules', 401], ['/api/v1/chat/messages', [401, 410]],
]) {
  const response = await fetch(origin + path);
  assert.ok((Array.isArray(expected) ? expected : [expected]).includes(response.status), `${path}: unexpected HTTP ${response.status}`);
  if (path === '/login') {
    assert.ok(response.headers.get('content-security-policy'));
    assert.ok(response.headers.get('strict-transport-security'));
    const html = await response.text();
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^\"]+)"/g)].map(match => match[1]);
    assert.ok(assets.some(asset => asset.endsWith('.js')));
    for (const asset of assets) {
      const served = await fetch(origin + asset);
      assert.equal(served.status, 200, asset);
      assert.match(served.headers.get('cache-control'), /max-age=31536000/);
    }
  }
  console.log(`PASS ${path}: ${response.status}`);
}
const redirect = await fetch('http://sihdesk.tech/login', { redirect: 'manual' });
assert.equal(redirect.status, 308);
assert.equal(redirect.headers.get('location'), origin + '/login');
console.log('PASS HTTP redirects to canonical HTTPS');

const csrf = await fetch(origin + '/api/v1/auth/csrf');
assert.equal(csrf.status, 200);
const { csrfToken } = await csrf.json();
const rawCookie = csrf.headers.getSetCookie().find(cookie => cookie.startsWith('smart_helpdesk_sid='));
assert.match(rawCookie, /; Secure/i);
assert.match(rawCookie, /; HttpOnly/i);
assert.match(rawCookie, /; SameSite=Lax/i);
const cookie = rawCookie.split(';')[0];
console.log('PASS persistent session cookie: Secure, HttpOnly, SameSite=Lax');
for (const headers of [
  { Origin: origin, Cookie: cookie },
  { Origin: 'https://foreign.invalid', Cookie: cookie, 'X-CSRF-Token': csrfToken },
]) {
  const response = await fetch(origin + '/api/v1/tickets', {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{}',
  });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error.code, 'CSRF_REJECTED');
}
console.log('PASS missing CSRF and foreign origin are rejected');
if (process.argv.includes('--restart')) {
  execFileSync('sudo', ['-n', 'systemctl', 'restart', 'sihdesk']);
  for (let attempt = 0; ; attempt += 1) {
    try {
      const ready = await fetch(origin + '/api/v1/ready');
      if (ready.status === 200) break;
    } catch {}
    if (attempt >= 15) throw new Error('Service did not recover after restart');
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  const resumed = await fetch(origin + '/api/v1/auth/csrf', { headers: { Cookie: cookie } });
  assert.equal(resumed.status, 200);
  assert.equal((await resumed.json()).csrfToken, csrfToken);
  console.log('PASS server restart preserves the MySQL-backed CSRF session');
}
const google = await fetch(origin + '/api/v1/auth/google', { redirect: 'manual' });
if (google.status === 302) {
  const url = new URL(google.headers.get('location'));
  assert.equal(url.hostname, 'accounts.google.com');
  assert.equal(url.searchParams.get('redirect_uri'), origin + '/api/v1/auth/google/callback');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(url.searchParams.get('state'));
  assert.ok(url.searchParams.get('nonce'));
  console.log('PASS Google redirect, HTTPS callback, PKCE, state and nonce; real login still requires owner');
} else {
  console.log(`PENDING Google integration: HTTP ${google.status}; credentials/real-account login required`);
}
