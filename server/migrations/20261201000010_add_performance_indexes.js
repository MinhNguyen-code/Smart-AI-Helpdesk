import { assertIdentity, targets } from '../src/db/targetPolicy.js';

async function hasIndex(knex, tableName, indexName) {
  const [rows] = await knex.raw('SHOW INDEX FROM ?? WHERE Key_name = ?', [tableName, indexName]);
  return rows.length > 0;
}

export async function up(knex) {
  const [rows] = await knex.raw(
    'SELECT DATABASE() AS selected_database, CURRENT_USER() AS matched_account'
  );
  const identity = rows[0];
  const environment =
    identity?.selected_database === targets.test.schema
      ? 'test'
      : identity?.selected_database === targets.production.schema
        ? 'production'
        : 'development';
  assertIdentity(environment, 'migration', identity);

  if (!(await hasIndex(knex, 'tickets', 'idx_tickets_created_at'))) {
    await knex.schema.alterTable('tickets', table => {
      table.index(['created_at'], 'idx_tickets_created_at');
    });
  }
  if (!(await hasIndex(knex, 'tickets', 'idx_tickets_assignee_status'))) {
    await knex.schema.alterTable('tickets', table => {
      table.index(['assignee_id', 'status'], 'idx_tickets_assignee_status');
    });
  }
  if (!(await hasIndex(knex, 'notifications', 'idx_notifications_recipient_read'))) {
    await knex.schema.alterTable('notifications', table => {
      table.index(['recipient_id', 'is_read'], 'idx_notifications_recipient_read');
    });
  }
}

export async function down() {
  throw new Error('Index rollback is not required for forward schema compatibility');
}
