import { assertMigrationIdentity } from '../src/db/targetPolicy.js';

async function hasIndex(db, tableName, indexName) {
  const [rows] = await db.raw('SHOW INDEX FROM ?? WHERE Key_name = ?', [tableName, indexName]);
  return rows.length > 0;
}

export async function up(db) {
  const [rows] = await db.raw('SELECT DATABASE() AS selected_database, CURRENT_USER() AS matched_account');
  assertMigrationIdentity(rows[0]);

  const indexes = [
    {
      table: 'ticket_history',
      name: 'idx_ticket_history_reopened_metrics',
      columns: ['event_type', 'created_at', 'ticket_id'],
    },
    {
      table: 'tickets',
      name: 'idx_tickets_backlog_metrics',
      columns: ['status', 'owner_unit_id', 'assignee_id', 'ticket_kind', 'approval_status'],
    },
    {
      table: 'tickets',
      name: 'idx_tickets_resolved_metrics',
      columns: ['resolved_at', 'status'],
    },
  ];

  for (const index of indexes) {
    if (await hasIndex(db, index.table, index.name)) continue;
    await db.schema.alterTable(index.table, table => table.index(index.columns, index.name));
  }
}

export async function down() {
  throw new Error('Reporting indexes require a reviewed forward recovery.');
}
