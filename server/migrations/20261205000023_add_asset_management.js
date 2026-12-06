import {assertMigrationIdentity} from '../src/db/targetPolicy.js';
export const config={transaction:false};
export async function up(db){
  const [rows]=await db.raw('SELECT DATABASE() AS selected_database,CURRENT_USER() AS matched_account');assertMigrationIdentity(rows[0]);
  if(!await db.schema.hasTable('assets'))await db.schema.createTable('assets',t=>{
    t.string('id',36).primary();t.enum('ownership',['PERSONAL','ORGANIZATION']).notNullable();
    t.string('asset_code',64).notNullable();t.string('code_scope',100).notNullable().unique();t.string('name',160).notNullable();
    t.enum('type',['LAPTOP','DESKTOP','PRINTER','NETWORK','PERIPHERAL','OTHER']).notNullable();
    t.integer('personal_owner_id').unsigned().nullable().references('id').inTable('users').onDelete('RESTRICT');
    t.integer('assignee_id').unsigned().nullable().references('id').inTable('users').onDelete('RESTRICT');
    t.integer('support_unit_id').unsigned().nullable().references('id').inTable('support_units').onDelete('RESTRICT');
    t.enum('status',['IN_STOCK','IN_USE','MAINTENANCE','RETIRED','LOST']).notNullable();
    t.string('serial_number',100).notNullable().defaultTo('');t.json('specifications').notNullable();
    t.date('purchased_on').nullable();t.date('warranty_until').nullable();t.boolean('is_archived').notNullable().defaultTo(false);
    t.integer('version').unsigned().notNullable().defaultTo(1);t.integer('created_by').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');t.string('creation_hash',64).notNullable();t.timestamps(true,true);
    t.index(['personal_owner_id','is_archived','id'],'idx_assets_personal');t.index(['assignee_id','is_archived','id'],'idx_assets_assignee');t.index(['support_unit_id','is_archived','id'],'idx_assets_support');
    t.index(['ownership','is_archived','status','id'],'idx_assets_org_status');
  });
  if(!await db.schema.hasTable('asset_events'))await db.schema.createTable('asset_events',t=>{
    t.increments('id').primary();t.string('asset_id',36).notNullable().references('id').inTable('assets').onDelete('RESTRICT');t.string('request_id',36).notNullable();t.string('payload_hash',64).notNullable();
    t.integer('actor_id').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');t.enum('action',['CREATED','UPDATED','ASSIGNED','RECLAIMED','MAINTENANCE']).notNullable();
    t.integer('version').unsigned().notNullable();t.json('snapshot').notNullable();t.timestamp('created_at').notNullable().defaultTo(db.fn.now());t.unique(['asset_id','request_id'],'uq_asset_request');t.index(['asset_id','id'],'idx_asset_events');
  });
  if(!await db.schema.hasTable('asset_maintenance'))await db.schema.createTable('asset_maintenance',t=>{
    t.string('id',36).primary();t.string('asset_id',36).notNullable().references('id').inTable('assets').onDelete('RESTRICT');t.integer('actor_id').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');
    t.date('performed_on').notNullable();t.enum('outcome',['PASS','ISSUE','NOT_VERIFIED']).notNullable();t.enum('visibility',['PUBLIC','INTERNAL']).notNullable();t.string('summary',1500).notNullable();t.date('next_due_on').nullable();t.timestamp('created_at').notNullable().defaultTo(db.fn.now());t.index(['asset_id','id'],'idx_asset_maintenance');
  });
  if(!await db.schema.hasTable('ticket_asset_snapshots'))await db.schema.createTable('ticket_asset_snapshots',t=>{
    t.increments('id').primary();t.string('request_id',36).notNullable().unique();t.integer('ticket_id').unsigned().notNullable().references('id').inTable('tickets').onDelete('RESTRICT');t.string('asset_id',36).notNullable().references('id').inTable('assets').onDelete('RESTRICT');
    t.integer('asset_version').unsigned().notNullable();t.integer('shared_by').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');t.string('payload_hash',64).notNullable();t.string('snapshot_hash',64).notNullable();t.json('snapshot').notNullable();t.timestamp('created_at').notNullable().defaultTo(db.fn.now());
    t.unique(['ticket_id','asset_id','shared_by','snapshot_hash'],'uq_ticket_asset_snapshot');t.index(['ticket_id','created_at','id'],'idx_ticket_asset_snapshots');t.index(['asset_id','ticket_id'],'idx_asset_tickets');
  });
}
export async function down(){throw new Error('Asset custody and shared snapshots require a reviewed forward migration.');}
