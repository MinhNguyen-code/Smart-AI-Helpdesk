import {assertMigrationIdentity} from '../src/db/targetPolicy.js';
export async function up(db){
 const[rows]=await db.raw('SELECT DATABASE() AS selected_database,CURRENT_USER() AS matched_account');assertMigrationIdentity(rows[0]);
 await db.schema.createTable('catalog_services',t=>{
  t.increments('id');t.string('name',180).notNullable();t.text('description').notNullable();t.text('conditions').notNullable();
  t.integer('category_id').unsigned().notNullable().references('id').inTable('categories').onDelete('RESTRICT');
  t.integer('owner_unit_id').unsigned().nullable().references('id').inTable('support_units').onDelete('RESTRICT');
  t.boolean('approval_required').notNullable().defaultTo(false);t.string('sla_priority',2).nullable();t.json('form_schema').notNullable();t.boolean('is_active').notNullable().defaultTo(false);t.integer('version').unsigned().notNullable().defaultTo(1);
  t.string('request_key',64).notNullable().unique();t.string('creation_hash',64).notNullable();t.integer('updated_by').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');t.timestamps(true,true);t.index(['is_active','id'],'idx_catalog_active');
 });
 await db.schema.alterTable('tickets',t=>{
  t.enum('ticket_kind',['INCIDENT','SERVICE_REQUEST']).notNullable().defaultTo('INCIDENT');
  t.integer('catalog_service_id').unsigned().nullable().references('id').inTable('catalog_services').onDelete('RESTRICT');
  t.json('service_snapshot').nullable();t.json('service_answers').nullable();t.string('service_request_hash',64).nullable();
  t.enum('approval_status',['NOT_REQUIRED','PENDING','APPROVED','REJECTED']).notNullable().defaultTo('NOT_REQUIRED');t.string('approval_note',1000).nullable();t.integer('approved_by').unsigned().nullable().references('id').inTable('users').onDelete('RESTRICT');t.dateTime('approval_at',{precision:3}).nullable();t.index(['ticket_kind','approval_status','created_at'],'idx_service_approval');
 });
}
export async function down(){throw new Error('Service requests and approval evidence require reviewed forward recovery.');}
