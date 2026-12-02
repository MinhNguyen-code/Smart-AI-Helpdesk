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

  const exists = await knex.schema.hasTable('chat_messages');
  if (exists) return;

  await knex.schema.createTable('chat_messages', table => {
    table.increments('id').primary();
    table.enum('channel', ['SUPPORT', 'IT_INTERNAL']).notNullable().defaultTo('SUPPORT');
    table.integer('sender_id').unsigned().notNullable().references('id').inTable('users').onDelete('CASCADE');
    table.integer('recipient_id').unsigned().nullable().references('id').inTable('users').onDelete('SET NULL');
    table.integer('ticket_id').unsigned().nullable().references('id').inTable('tickets').onDelete('SET NULL');
    table.text('message').notNullable();
    table.dateTime('created_at').notNullable().defaultTo(knex.fn.now());
    table.index(['channel', 'created_at'], 'idx_chat_channel_created_at');
    table.index(['sender_id', 'recipient_id'], 'idx_chat_participants');
  });
}

export async function down() {
  throw new Error('Dropping chat_messages requires an approved recovery plan');
}
