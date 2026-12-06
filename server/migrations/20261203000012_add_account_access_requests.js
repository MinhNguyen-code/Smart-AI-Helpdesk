import { assertMigrationIdentity } from '../src/db/targetPolicy.js';

export async function up(knex) {
  const [rows] = await knex.raw('SELECT DATABASE() AS selected_database, CURRENT_USER() AS matched_account');
  assertMigrationIdentity(rows[0]);
  if (await knex.schema.hasTable('account_access_requests')) return;
  await knex.schema.createTable('account_access_requests', table => {
    table.increments('id').primary();
    table.string('email', 255).notNullable().unique();
    table.string('google_sub', 255).notNullable().unique();
    table.string('full_name', 255).notNullable();
    table.enum('status', ['PENDING_APPROVAL', 'APPROVED', 'REJECTED']).notNullable().defaultTo('PENDING_APPROVAL');
    table.integer('version').unsigned().notNullable().defaultTo(1);
    table.integer('reviewed_by').unsigned().nullable().references('id').inTable('users').onDelete('RESTRICT');
    table.integer('approved_user_id').unsigned().nullable().references('id').inTable('users').onDelete('RESTRICT');
    table.dateTime('reviewed_at').nullable();
    table.timestamps(true, true);
    table.index(['status', 'created_at'], 'idx_access_request_status_created');
  });
}
export async function down() { throw new Error('Access request history requires a reviewed recovery plan'); }
