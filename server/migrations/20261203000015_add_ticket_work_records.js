import {assertMigrationIdentity} from '../src/db/targetPolicy.js';
export const config = {transaction:false};
export async function up(knex){
 const [identity]=await knex.raw('SELECT DATABASE() AS selected_database,CURRENT_USER() AS matched_account');
 assertMigrationIdentity(identity[0]);
 if(!await knex.schema.hasColumn('tickets','work_plan_required'))await knex.schema.alterTable('tickets',t=>t.boolean('work_plan_required').notNullable().defaultTo(false));
 if(!await knex.schema.hasTable('ticket_work_records'))await knex.schema.createTable('ticket_work_records',t=>{
  t.integer('ticket_id').unsigned().primary().references('id').inTable('tickets').onDelete('RESTRICT');
  t.string('template_key',32).notNullable();t.integer('version').unsigned().notNullable().defaultTo(1);
  for(const key of ['location','asset_label'])t.string(key,160).notNullable().defaultTo('');
  for(const key of ['diagnosis','root_cause','actions_taken','verification','public_summary','follow_up'])t.text(key).notNullable();
  t.json('checks').notNullable();t.text('published_summary').nullable();t.dateTime('published_at').nullable();
  t.integer('updated_by').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');t.timestamps(true,true);
 });
 if(!await knex.schema.hasTable('ticket_work_entries'))await knex.schema.createTable('ticket_work_entries',t=>{
  t.increments('id').primary();t.integer('ticket_id').unsigned().notNullable().references('id').inTable('tickets').onDelete('RESTRICT');
  t.integer('author_id').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');
  t.string('entry_type',32).notNullable();t.text('body').notNullable();t.string('client_message_id',36).nullable();
  t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
  t.unique(['ticket_id','author_id','client_message_id'],'uq_work_entry_retry');t.index(['ticket_id','id'],'idx_work_entry_cursor');
 });
}
export async function down(){throw new Error('Keep work records and audit history; review recovery instead of migration down.');}
