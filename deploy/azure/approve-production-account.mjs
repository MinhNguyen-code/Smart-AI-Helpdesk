// Operator-only tool installed under /opt/sihdesk/tools; dry-run unless --apply.
import { db } from '/opt/sihdesk/current/server/src/db/index.js';
import { assertIdentity } from '/opt/sihdesk/current/server/src/db/targetPolicy.js';

const [address, role, flag] = process.argv.slice(2);
const email = String(address || '').trim().toLowerCase();
const apply = flag === '--apply';
try {
  if (process.env.NODE_ENV !== 'production' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || !['ADMIN', 'IT_AGENT', 'END_USER'].includes(role) || (flag && !apply)) {
    throw new Error('Usage: approved-email ADMIN|IT_AGENT|END_USER [--apply]');
  }
  const [rows] = await db.raw('SELECT DATABASE() AS selected_database, CURRENT_USER() AS matched_account');
  assertIdentity('production', 'runtime', rows[0]);
  await db.transaction(async trx => {
    const existing = await trx('users').where({ email }).forUpdate().first();
    if (existing && (existing.role !== role || !existing.is_active)) {
      throw new Error('EXISTING_ACCOUNT_CONFLICT');
    }
    if (apply && !existing) {
      const [id] = await trx('users').insert({
        email, full_name: 'Owner-approved production account', role, is_active: true,
      });
      await trx('audit_logs').insert({
        actor_id: null, action: 'PRODUCTION_ACCOUNT_APPROVED', entity_type: 'user', entity_id: String(id),
        safe_metadata: JSON.stringify({ source: 'explicit-owner-approval', role }),
      });
    }
    console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', targetVerified: true, role,
      existing: Boolean(existing), wouldCreate: !existing, created: apply && !existing }));
  });
} catch (error) {
  console.error(error.code || error.message || 'ACCOUNT_APPROVAL_FAILED');
  process.exitCode = 1;
} finally {
  await db.destroy();
}
