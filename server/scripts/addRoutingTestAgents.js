import { pathToFileURL } from 'node:url';
import { routingDefaults } from '../src/modules/routing/routingPolicy.js';

export const routingTestAgents = [
  { email: 'network.01@routing-test.example.invalid', full_name: '[TEST] IT Mạng 01', unit_code: 'NETWORK' },
  { email: 'network.02@routing-test.example.invalid', full_name: '[TEST] IT Mạng 02', unit_code: 'NETWORK' },
  { email: 'application.01@routing-test.example.invalid', full_name: '[TEST] Ứng dụng LMS 01', unit_code: 'APPLICATION_LMS' },
  { email: 'hardware.01@routing-test.example.invalid', full_name: '[TEST] Phần cứng 01', unit_code: 'HARDWARE_ONSITE' },
  { email: 'account.01@routing-test.example.invalid', full_name: '[TEST] Tài khoản 01', unit_code: 'ACCOUNT_ACCESS' },
];

// Owner-authorized local demo setup. These are allocation records, not Google
// accounts. Never create Google subjects, passwords, sessions or a login bypass.
async function main() {
  const flags = new Set(process.argv.slice(2));
  if ([...flags].some(flag => !['--apply', '--configure-routing'].includes(flag))) throw new Error('INVALID_SETUP_ARGUMENT');
  if ((process.env.NODE_ENV || 'development') !== 'development') throw new Error('TEST_AGENT_SETUP_DEVELOPMENT_ONLY');
  const apply = flags.has('--apply');
  const configure = flags.has('--configure-routing');
  if (configure && !apply) throw new Error('ROUTING_SETUP_REQUIRES_EXPLICIT_APPLY');
  const [{ db }, { default: config }, { assertIdentity, assertTarget }, { lockRouting, routingTransaction }] = await Promise.all([
    import('../src/db/index.js'), import('../src/config/index.js'), import('../src/db/targetPolicy.js'),
    import('../src/modules/routing/routingService.js'),
  ]);
  try {
    assertTarget('development', 'runtime', db.client.config.connection);
    if (config.nodeEnv !== 'development') throw new Error('TEST_AGENT_SETUP_DEVELOPMENT_ONLY');
    const [identity] = await db.raw('SELECT DATABASE() AS selected_database, CURRENT_USER() AS matched_account');
    assertIdentity('development', 'runtime', identity[0]);
    const result = await routingTransaction(db, async trx => {
      // Match normal allocation's lock order before touching memberships/users.
      const settings = configure ? await lockRouting(trx) : null;
      const query = trx('users').whereIn('email', routingTestAgents.map(agent => agent.email));
      if (apply) query.forUpdate();
      const existing = await query;
      for (const row of existing) {
        const intended = routingTestAgents.find(agent => agent.email === row.email);
        if (row.role !== 'IT_AGENT' || !row.is_active || row.google_sub !== null || row.full_name !== intended.full_name) {
          throw new Error('EXISTING_TEST_ACCOUNT_CONFLICT');
        }
      }
      const missing = routingTestAgents.filter(agent => !existing.some(row => row.email === agent.email));
      if (!apply) return { mode: 'dry-run', would_create: missing.length, existing: existing.length,
        agents: routingTestAgents.map(agent => ({ ...agent, role: 'IT_AGENT', google_linked: false })) };
      for (const agent of missing) {
        const [id] = await trx('users').insert({ email: agent.email, full_name: agent.full_name, role: 'IT_AGENT', is_active: true });
        await trx('audit_logs').insert({ actor_id: null, action: 'TEST_AGENT_CREATED', entity_type: 'user', entity_id: String(id),
          safe_metadata: JSON.stringify({ source: 'owner_authorized_cli_2026_11_26', purpose: 'routing_test', unit_code: agent.unit_code, google_linked: false }) });
      }
      const users = await trx('users').whereIn('email', routingTestAgents.map(agent => agent.email));
      let routingChanged = false;
      if (configure) {
        const existingUnits = await trx('support_units');
        if (!settings.auto_assign && (settings.version !== 1 || existingUnits.length)) throw new Error('REVIEW_EXISTING_AUTO_ASSIGN_SETTING');
        for (const defaults of routingDefaults) {
          let unit = existingUnits.find(row => row.code === defaults.code);
          if (unit && !unit.is_active) throw new Error('EXISTING_UNIT_INACTIVE');
          if (!unit) {
            const [id] = await trx('support_units').insert({ code: defaults.code, name: defaults.name, is_active: true });
            unit = { id, code: defaults.code }; routingChanged = true;
          }
          const category = await trx('categories').where({ name: defaults.category, is_active: true }).first();
          if (!category) throw new Error('ROUTING_CATEGORY_MISSING');
          const route = await trx('category_unit_routes').where('category_id', category.id).first();
          if (route && route.unit_id !== unit.id) throw new Error('EXISTING_CATEGORY_ROUTE_CONFLICT');
          if (!route) {
            await trx('category_unit_routes').insert({ category_id: category.id, unit_id: unit.id, keywords: JSON.stringify(defaults.keywords) });
            routingChanged = true;
          }
          for (const profile of routingTestAgents.filter(agent => agent.unit_code === unit.code)) {
            const user = users.find(row => row.email === profile.email);
            if (!await trx('support_unit_memberships').where({ unit_id: unit.id, user_id: user.id }).first()) {
              await trx('support_unit_memberships').insert({ unit_id: unit.id, user_id: user.id, is_available: true });
              routingChanged = true;
            }
          }
        }
        if (routingChanged) {
          await trx('routing_settings').where('id', 1).update({ version: settings.version + 1, auto_assign: true });
          await trx('audit_logs').insert({ actor_id: null, action: 'TEST_ROUTING_CONFIGURED', entity_type: 'routing', entity_id: '1',
            safe_metadata: JSON.stringify({ source: 'owner_authorized_cli_2026_11_26', version: settings.version + 1,
              user_ids: users.map(user => user.id), unit_codes: routingDefaults.map(unit => unit.code) }) });
        }
      }
      return { mode: 'apply', created: missing.length, reused: existing.length, routingChanged,
        agents: users.map(user => ({ id: user.id, email: user.email, full_name: user.full_name, role: user.role,
          google_linked: Boolean(user.google_sub), unit_code: routingTestAgents.find(agent => agent.email === user.email).unit_code })) };
    });
    console.log(JSON.stringify({ target_verified: true, ...result }, null, 2));
  } finally { await db.destroy(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.code || error.message); process.exitCode = 1; });
}
