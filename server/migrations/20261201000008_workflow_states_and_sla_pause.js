import { assertIdentity, targets } from '../src/db/targetPolicy.js';

const oldEnum = "enum('OPEN','IN_PROGRESS','RESOLVED')";
const expandedEnum = "enum('OPEN','IN_PROGRESS','RESOLVED','PENDING_USER','CLOSED')";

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

  const [columns] = await knex.raw(
    "SHOW COLUMNS FROM tickets WHERE Field IN ('status','closed_at','pending_user_started_at','sla_paused_seconds')"
  );
  const statusCol = columns.find(column => column.Field === 'status');
  const hasClosedAt = columns.some(column => column.Field === 'closed_at');
  const hasPendingStarted = columns.some(column => column.Field === 'pending_user_started_at');
  const hasPausedSeconds = columns.some(column => column.Field === 'sla_paused_seconds');

  if (statusCol?.Null !== 'NO' || statusCol.Default !== 'OPEN') {
    throw new Error('WORKFLOW_STATUS_SCHEMA_UNEXPECTED');
  }
  if (![oldEnum, expandedEnum].includes(statusCol.Type)) {
    throw new Error('WORKFLOW_STATUS_SCHEMA_UNEXPECTED');
  }

  const alterClauses = [];
  if (statusCol.Type !== expandedEnum) {
    alterClauses.push(`MODIFY COLUMN status ${expandedEnum} NOT NULL DEFAULT 'OPEN'`);
  }
  if (!hasClosedAt) {
    alterClauses.push('ADD COLUMN closed_at DATETIME NULL');
  }
  if (!hasPendingStarted) {
    alterClauses.push('ADD COLUMN pending_user_started_at DATETIME NULL');
  }
  if (!hasPausedSeconds) {
    alterClauses.push('ADD COLUMN sla_paused_seconds INT UNSIGNED NOT NULL DEFAULT 0');
  }

  if (alterClauses.length > 0) {
    await knex.raw(`ALTER TABLE tickets ${alterClauses.join(', ')}`);
  }
}

export async function down() {
  throw new Error(
    'Workflow and SLA pause rollback requires an approved recovery plan preserving new ticket states'
  );
}
