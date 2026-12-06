import {assertMigrationIdentity} from '../src/db/targetPolicy.js';

export const config = {transaction: false};
export async function up(db) {
  const [rows] = await db.raw('SELECT DATABASE() AS selected_database,CURRENT_USER() AS matched_account');
  assertMigrationIdentity(rows[0]);
  if (!await db.schema.hasTable('incident_records')) await db.schema.createTable('incident_records', t => {
    t.string('id',36).primary();
    t.enum('kind',['MAJOR_INCIDENT','PROBLEM']).notNullable();
    t.string('title',180).notNullable();
    t.text('summary').notNullable();
    t.string('location',160).notNullable().defaultTo('');
    t.integer('category_id').unsigned().nullable().references('id').inTable('categories').onDelete('RESTRICT');
    t.integer('it_service_id').unsigned().nullable().references('id').inTable('it_services').onDelete('RESTRICT');
    t.integer('owner_id').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');
    t.integer('owner_unit_id').unsigned().nullable().references('id').inTable('support_units').onDelete('RESTRICT');
    t.string('incident_id',36).nullable().references('id').inTable('incident_records').onDelete('RESTRICT');
    t.enum('status',['OPEN','INVESTIGATING','MITIGATED','RESOLVED','CLOSED']).notNullable().defaultTo('OPEN');
    t.enum('root_cause_state',['UNKNOWN','HYPOTHESIS','CONFIRMED']).notNullable().defaultTo('UNKNOWN');
    t.text('root_cause').notNullable();
    t.text('workaround').notNullable();
    t.text('permanent_solution').notNullable();
    t.json('prevention').notNullable();
    t.integer('version').unsigned().notNullable().defaultTo(1);
    t.integer('created_by').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');
    t.string('creation_hash',64).notNullable();
    t.timestamps(true,true);
    t.index(['owner_id','updated_at','id'],'idx_incident_owner');
    t.index(['owner_unit_id','status','id'],'idx_incident_unit_status');
    t.index(['it_service_id','kind','status'],'idx_incident_service');
  });
  if (!await db.schema.hasTable('incident_ticket_links')) await db.schema.createTable('incident_ticket_links',t => {
    t.string('record_id',36).notNullable().references('id').inTable('incident_records').onDelete('RESTRICT');
    t.integer('ticket_id').unsigned().notNullable().references('id').inTable('tickets').onDelete('RESTRICT');
    t.primary(['record_id','ticket_id']);
    t.boolean('is_active').notNullable().defaultTo(true);
    t.integer('linked_by').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');
    t.timestamps(true,true);
    t.index(['ticket_id','is_active','record_id'],'idx_ticket_incident_links');
  });
  if (!await db.schema.hasTable('incident_events')) await db.schema.createTable('incident_events',t => {
    t.increments('id').primary();
    t.string('record_id',36).notNullable().references('id').inTable('incident_records').onDelete('RESTRICT');
    t.string('request_id',36).notNullable();
    t.string('payload_hash',64).notNullable();
    t.integer('actor_id').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');
    t.enum('action',['CREATED','UPDATED','LINKED','UNLINKED','PUBLIC_UPDATE']).notNullable();
    t.integer('version').unsigned().notNullable();
    t.json('snapshot').notNullable();
    t.timestamp('created_at').notNullable().defaultTo(db.fn.now());
    t.unique(['record_id','request_id'],'uq_incident_request');
    t.index(['record_id','id'],'idx_incident_events');
  });
}
export async function down() {
  throw new Error('Investigation history requires a reviewed forward migration.');
}
