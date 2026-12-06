import { assertMigrationIdentity } from '../src/db/targetPolicy.js';

export async function up(knex) {
  const [rows] = await knex.raw('SELECT DATABASE() AS selected_database, CURRENT_USER() AS matched_account');
  assertMigrationIdentity(rows[0]);
  if (!await knex.schema.hasTable('chat_read_positions')) await knex.schema.createTable('chat_read_positions', table => {
    table.integer('user_id').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');
    table.enum('channel', ['SUPPORT', 'IT_INTERNAL']).notNullable();
    // peer_id=0 denotes a channel; positive IDs denote the other participant.
    table.integer('peer_id').unsigned().notNullable().defaultTo(0);
    table.integer('last_message_id').unsigned().notNullable().defaultTo(0);
    table.dateTime('read_at').notNullable();
    table.primary(['user_id', 'channel', 'peer_id']);
  });
  const [indexes] = await knex.raw("SHOW INDEX FROM chat_messages WHERE Key_name = 'idx_chat_channel_id'");
  if (!indexes.length) await knex.schema.alterTable('chat_messages', table => {
    table.index(['channel', 'id'], 'idx_chat_channel_id');
  });
  if (!await knex.schema.hasColumn('chat_messages', 'client_message_id')) await knex.schema.alterTable('chat_messages', table => {
    table.string('client_message_id', 36).nullable();
    table.unique(['sender_id', 'client_message_id'], 'uq_chat_sender_request');
  });
}
export async function down() { throw new Error('Chat history/read evidence requires a reviewed recovery plan'); }
