import { assertMigrationIdentity } from '../src/db/targetPolicy.js';
export const config = { transaction: false };
export async function up(knex) {
  const [rows] = await knex.raw('SELECT DATABASE() AS selected_database, CURRENT_USER() AS matched_account');
  assertMigrationIdentity(rows[0]);
  if (!await knex.schema.hasTable('conversations')) await knex.schema.createTable('conversations', t => {
    t.increments('id').primary();
    t.enum('kind', ['TEAM_CHANNEL', 'DIRECT_MESSAGE', 'TICKET_SUPPORT']).notNullable();
    t.string('identity_key', 100).notNullable().unique();
    t.integer('unit_id').unsigned().nullable().unique().references('id').inTable('support_units').onDelete('RESTRICT');
    t.integer('ticket_id').unsigned().nullable().unique().references('id').inTable('tickets').onDelete('RESTRICT');
    t.integer('user_low_id').unsigned().nullable().references('id').inTable('users').onDelete('RESTRICT');
    t.integer('user_high_id').unsigned().nullable().references('id').inTable('users').onDelete('RESTRICT');
    t.boolean('is_archived').notNullable().defaultTo(false);
    t.timestamps(true, true);
    t.index(['user_low_id', 'user_high_id'], 'idx_conversation_pair');
    t.index(['kind', 'updated_at', 'id'], 'idx_conversation_recent');
  });
  if (!await knex.schema.hasTable('conversation_messages')) await knex.schema.createTable('conversation_messages', t => {
    t.increments('id').primary();
    t.integer('conversation_id').unsigned().notNullable().references('id').inTable('conversations').onDelete('RESTRICT');
    t.integer('sender_id').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');
    t.text('body').notNullable();
    t.string('client_message_id', 36).notNullable();
    t.integer('legacy_chat_message_id').unsigned().nullable().unique().references('id').inTable('chat_messages').onDelete('RESTRICT');
    t.dateTime('created_at', { precision: 3 }).notNullable().defaultTo(knex.fn.now(3));
    t.unique(['sender_id', 'client_message_id'], 'uq_conversation_client_send');
    t.index(['conversation_id', 'id'], 'idx_conversation_message_cursor');
  });
  if (!await knex.schema.hasTable('conversation_reads')) await knex.schema.createTable('conversation_reads', t => {
    t.integer('conversation_id').unsigned().notNullable().references('id').inTable('conversations').onDelete('RESTRICT');
    t.integer('user_id').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');
    t.integer('last_message_id').unsigned().notNullable().defaultTo(0);
    t.dateTime('read_at').notNullable(); t.primary(['conversation_id', 'user_id']);
  });
  if (!await knex.schema.hasTable('legacy_chat_review')) await knex.schema.createTable('legacy_chat_review', t => {
    t.integer('message_id').unsigned().primary().references('id').inTable('chat_messages').onDelete('RESTRICT');
    t.string('reason', 100).notNullable(); t.timestamp('created_at').defaultTo(knex.fn.now());
  });
  if (!await knex.schema.hasColumn('notifications', 'conversation_id')) await knex.schema.alterTable('notifications', t => {
    t.integer('conversation_id').unsigned().nullable().references('id').inTable('conversations').onDelete('RESTRICT');
    t.index(['conversation_id', 'recipient_id', 'is_read'], 'idx_notification_conversation');
  });
  if (!await knex.schema.hasColumn('notifications', 'conversation_message_id')) await knex.schema.alterTable('notifications', t => {
    t.integer('conversation_message_id').unsigned().nullable().references('id').inTable('conversation_messages').onDelete('RESTRICT');
  });
  // Only the two recorded staff participants have an unambiguous reusable scope.
  // Old group messages and END_USER DMs cannot be safely assigned to a ticket: preserve and quarantine them.
  await knex.transaction(async trx => {
    await trx.raw(`INSERT IGNORE INTO conversations (kind,identity_key,user_low_id,user_high_id,created_at,updated_at)
      SELECT 'DIRECT_MESSAGE',CONCAT('dm:',pairs.lo,':',pairs.hi),pairs.lo,pairs.hi,pairs.first_at,pairs.last_at
      FROM (SELECT LEAST(m.sender_id,m.recipient_id) AS lo,GREATEST(m.sender_id,m.recipient_id) AS hi,
        MIN(m.created_at) AS first_at,MAX(m.created_at) AS last_at
        FROM chat_messages m JOIN users a ON a.id=m.sender_id JOIN users b ON b.id=m.recipient_id
        WHERE m.sender_id<>m.recipient_id AND a.role IN ('ADMIN','IT_AGENT') AND b.role IN ('ADMIN','IT_AGENT')
        GROUP BY lo,hi) AS pairs`);
    await trx.raw(`INSERT IGNORE INTO conversation_messages (conversation_id,sender_id,body,client_message_id,legacy_chat_message_id,created_at)
      SELECT c.id,m.sender_id,m.message,CONCAT('legacy-',m.id),m.id,m.created_at FROM chat_messages m
      JOIN conversations c ON c.identity_key=CONCAT('dm:',LEAST(m.sender_id,m.recipient_id),':',GREATEST(m.sender_id,m.recipient_id))
      WHERE m.sender_id<>m.recipient_id AND c.kind='DIRECT_MESSAGE' ORDER BY m.id`);
    await trx.raw(`INSERT IGNORE INTO legacy_chat_review (message_id,reason)
      SELECT m.id,'SCOPE_REQUIRES_OWNER_REVIEW' FROM chat_messages m LEFT JOIN conversation_messages n ON n.legacy_chat_message_id=m.id WHERE n.id IS NULL`);
    await trx.raw(`INSERT IGNORE INTO conversations (kind,identity_key,unit_id)
      SELECT 'TEAM_CHANNEL',CONCAT('team:',id),id FROM support_units`);
  });
}
export async function down() { throw new Error('Conversation rollback must retain messages and quarantine; use compatible code rollback, never migration down.'); }
