import { db } from '/opt/sihdesk/current/server/src/db/index.js';
import { assertIdentity } from '/opt/sihdesk/current/server/src/db/targetPolicy.js';

// Read an owner-approved roster from a protected operator file; never publish personal addresses in source.
import { readFile } from 'node:fs/promises';
let emails = [];
const apply = process.argv.includes('--apply');
try {
  if (!process.env.APPROVED_EMAILS_FILE) throw new Error('APPROVED_EMAILS_FILE_REQUIRED');
  emails = JSON.parse(await readFile(process.env.APPROVED_EMAILS_FILE, 'utf8'));
  if (Array.isArray(emails)) emails = emails.map(email => typeof email === 'string' ? email.trim().toLowerCase() : email);
  if (!Array.isArray(emails) || emails.length !== 7 || new Set(emails).size !== 7 || emails.some(email => typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new Error('EXACT_APPROVED_ROSTER_REQUIRED');
  emails = emails.map(email => email.trim().toLowerCase());
  if (process.env.NODE_ENV !== 'production') throw new Error('PRODUCTION_REQUIRED');
  const [rows] = await db.raw('SELECT DATABASE() AS selected_database, CURRENT_USER() AS matched_account');
  assertIdentity('production', 'runtime', rows[0]);
  await db.transaction(async trx => {
    const existing = await trx('users').whereIn('email', emails).forUpdate();
    const missing = emails.filter(email => !existing.some(row => row.email.toLowerCase() === email));
    if (apply) for (const email of missing) {
      const [id] = await trx('users').insert({
        email, full_name: 'Chờ xác thực Google', role: 'END_USER', is_active: true,
      });
      await trx('audit_logs').insert({ actor_id: null, action: 'PRODUCTION_ACCOUNT_APPROVED',
        entity_type: 'user', entity_id: String(id),
        safe_metadata: JSON.stringify({ source: 'owner-approved-seven-test-users', role: 'END_USER' }) });
    }
    console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', requested: emails.length,
      existingUnchanged: existing.length, newEndUsers: missing.length, created: apply ? missing.length : 0 }));
  });
} catch (error) { console.error(['APPROVED_EMAILS_FILE_REQUIRED', 'EXACT_APPROVED_ROSTER_REQUIRED', 'PRODUCTION_REQUIRED'].includes(error.message) ? error.message : 'APPROVED_ROSTER_OPERATION_FAILED'); process.exitCode = 1; }
finally { await db.destroy(); }

