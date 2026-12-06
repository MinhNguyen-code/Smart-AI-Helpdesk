import {assertMigrationIdentity} from '../src/db/targetPolicy.js';
export async function up(db){const[rows]=await db.raw('SELECT DATABASE() AS selected_database,CURRENT_USER() AS matched_account');assertMigrationIdentity(rows[0]);await db.schema.alterTable('diagnostic_sessions',t=>{t.json('action_results').nullable();t.json('context').nullable();});}
export async function down(){throw new Error('Preserve diagnostic attempts and context; use reviewed forward recovery.');}
