import {assertMigrationIdentity} from '../src/db/targetPolicy.js';
export const config={transaction:false};
export async function up(db){
  const[rows]=await db.raw('SELECT DATABASE() AS selected_database,CURRENT_USER() AS matched_account');assertMigrationIdentity(rows[0]);
  // B13 measured the common updated-desc/id-desc page as ALL + filesort.
  // One narrow order index; no data rewrite, role or ticket lifecycle change.
  const[indexes]=await db.raw('SELECT 1 FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name=? AND index_name=? LIMIT 1',['tickets','idx_tickets_updated_id']);
  if(!indexes.length)await db.schema.alterTable('tickets',t=>t.index(['updated_at','id'],'idx_tickets_updated_id'));
}
export async function down(){throw new Error('Forward-only local upgrade; preserve applied migrations.');}
