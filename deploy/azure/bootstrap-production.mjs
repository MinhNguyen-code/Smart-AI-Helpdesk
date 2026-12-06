import { db } from '../../server/src/db/index.js';
import { assertIdentity } from '../../server/src/db/targetPolicy.js';
import { seed } from '../../server/seeds/01_initial_data.js';

try {
  if (process.env.NODE_ENV !== 'production') throw new Error('PRODUCTION_REQUIRED');
  const [rows] = await db.raw('SELECT DATABASE() AS selected_database, CURRENT_USER() AS matched_account');
  assertIdentity('production', 'runtime', rows[0]);
  const email = (process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('APPROVED_ADMIN_REQUIRED');
  await db.transaction(async trx => {
    const existing = await trx('users').where({ email }).forUpdate().first();
    if (existing && (existing.role !== 'ADMIN' || !existing.is_active)) {
      throw new Error('EXISTING_ADMIN_CONFLICT');
    }
    // This reviewed seed contains only categories, priority rules and SLA policies.
    // It never inserts tickets, comments, synthetic users or chat messages.
    await seed(trx);
    if (!existing) {
      const [id] = await trx('users').insert({
        email, full_name: 'Production Administrator', role: 'ADMIN', is_active: true,
      });
      await trx('audit_logs').insert({
        actor_id: id, action: 'PRODUCTION_ADMIN_BOOTSTRAP', entity_type: 'user', entity_id: id,
        safe_metadata: JSON.stringify({ source: 'owner-approved-deployment' }),
      });
    }
  });
  console.log('Production reference data and approved administrator ready; no demo records inserted.');
} catch (error) {
  console.error(error.code || error.message || 'BOOTSTRAP_FAILED');
  process.exitCode = 1;
} finally {
  await db.destroy();
}
