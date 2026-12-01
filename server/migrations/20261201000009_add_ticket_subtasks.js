import { assertIdentity, targets } from '../src/db/targetPolicy.js';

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

  if (await knex.schema.hasTable('ticket_tasks')) return;

  await knex.schema.createTable('ticket_tasks', table => {
    table.increments('id').primary();
    table
      .integer('ticket_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('tickets')
      .onDelete('CASCADE');
    table
      .integer('unit_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('support_units')
      .onDelete('RESTRICT');
    table
      .integer('assignee_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');
    table
      .integer('created_by')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');
    table.string('title', 255).notNullable();
    table.text('description').nullable();
    table.enum('status', ['OPEN', 'IN_PROGRESS', 'RESOLVED']).notNullable().defaultTo('OPEN');
    table.integer('version').unsigned().notNullable().defaultTo(1);
    table.dateTime('resolved_at').nullable();
    table.timestamps(true, true);

    table.index(['ticket_id'], 'idx_ticket_tasks_ticket');
    table.index(['unit_id', 'status'], 'idx_ticket_tasks_unit_status');
    table.index(['assignee_id', 'status'], 'idx_ticket_tasks_assignee_status');
  });
}

export async function down() {
  throw new Error(
    'Subtask rollback requires an approved recovery plan preserving multi-unit work history'
  );
}
