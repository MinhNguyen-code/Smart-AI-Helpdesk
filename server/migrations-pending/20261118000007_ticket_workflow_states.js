// Review draft only. Move into server/migrations after specification and rollout approval.
import { assertIdentity, targets } from '../src/db/targetPolicy.js';

const oldEnum = "enum('OPEN','IN_PROGRESS','RESOLVED')";
const expandedEnum = "enum('OPEN','IN_PROGRESS','RESOLVED','PENDING_USER','CLOSED')";

export async function up(knex) {
  const [rows] = await knex.raw('SELECT DATABASE() AS selected_database, CURRENT_USER() AS matched_account');
  const identity = rows[0];
  const environment = identity?.selected_database === targets.test.schema ? 'test' : 'development';
  assertIdentity(environment, 'migration', identity);
  const [columns] = await knex.raw("SHOW COLUMNS FROM tickets WHERE Field IN ('status','closed_at')");
  const status = columns.find(column => column.Field === 'status');
  const closed = columns.find(column => column.Field === 'closed_at');
  if (status?.Null !== 'NO' || status.Default !== 'OPEN') throw new Error('WORKFLOW_STATUS_SCHEMA_UNEXPECTED');
  if (status.Type === expandedEnum && closed?.Type === 'datetime' && closed.Null === 'YES') return;
  if (status.Type !== oldEnum || closed) throw new Error('WORKFLOW_STATUS_SCHEMA_UNEXPECTED');
  await knex.raw(`ALTER TABLE tickets MODIFY COLUMN status ${expandedEnum} NOT NULL DEFAULT 'OPEN',
    ADD COLUMN closed_at DATETIME NULL`);
}

export async function down() {
  throw new Error('Workflow rollback requires an approved recovery plan that preserves new ticket states');
}
