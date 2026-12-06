import {assertMigrationIdentity} from '../src/db/targetPolicy.js';
export const config={transaction:false};
export async function up(db){
 const [identity]=await db.raw('SELECT DATABASE() AS selected_database,CURRENT_USER() AS matched_account');assertMigrationIdentity(identity[0]);
 if(!await db.schema.hasTable('knowledge_categories'))await db.schema.createTable('knowledge_categories',t=>{
  t.increments('id').primary();t.string('slug',80).notNullable().unique();t.string('name',120).notNullable();t.string('description',500).notNullable().defaultTo('');t.boolean('is_active').notNullable().defaultTo(true);t.integer('version').unsigned().notNullable().defaultTo(1);t.timestamps(true,true);
 });
 if(!await db.schema.hasTable('knowledge_articles'))await db.schema.createTable('knowledge_articles',t=>{
  t.increments('id').primary();t.string('legacy_key',80).nullable().unique();t.string('title',180).notNullable();t.string('summary',500).notNullable().defaultTo('');t.text('body','mediumtext').notNullable();
  t.integer('category_id').unsigned().notNullable().references('id').inTable('knowledge_categories').onDelete('RESTRICT');t.enum('audience',['ALL','STAFF']).notNullable().defaultTo('ALL');
  t.enum('status',['DRAFT','IN_REVIEW','PUBLISHED','ARCHIVED']).notNullable().defaultTo('DRAFT');t.integer('version').unsigned().notNullable().defaultTo(1);t.integer('current_revision').unsigned().notNullable().defaultTo(1);t.integer('published_revision').unsigned().nullable();
  for(const field of ['created_by','updated_by'])t.integer(field).unsigned().nullable().references('id').inTable('users').onDelete('RESTRICT');
  t.integer('source_ticket_id').unsigned().nullable().references('id').inTable('tickets').onDelete('RESTRICT');t.string('review_note',1000).nullable();t.dateTime('published_at').nullable();t.timestamps(true,true);t.index(['status','category_id','id'],'idx_kb_workflow');t.index(['created_by','updated_at','id'],'idx_kb_author');
 });
 if(!await db.schema.hasTable('knowledge_revisions'))await db.schema.createTable('knowledge_revisions',t=>{
  t.integer('article_id').unsigned().notNullable().references('id').inTable('knowledge_articles').onDelete('RESTRICT');t.integer('revision').unsigned().notNullable();t.primary(['article_id','revision']);
  t.string('title',180).notNullable();t.string('summary',500).notNullable();t.text('body','mediumtext').notNullable();t.integer('category_id').unsigned().notNullable().references('id').inTable('knowledge_categories').onDelete('RESTRICT');t.enum('audience',['ALL','STAFF']).notNullable();t.integer('changed_by').unsigned().nullable().references('id').inTable('users').onDelete('RESTRICT');t.string('change_note',1000).notNullable().defaultTo('');t.timestamp('created_at').notNullable().defaultTo(db.fn.now());
 });
 const constraint=await db('information_schema.TABLE_CONSTRAINTS').where({TABLE_SCHEMA:identity[0].selected_database,TABLE_NAME:'knowledge_articles',CONSTRAINT_NAME:'fk_kb_published_revision'}).first();
 if(!constraint)await db.schema.alterTable('knowledge_articles',t=>t.foreign(['id','published_revision'],'fk_kb_published_revision').references(['article_id','revision']).inTable('knowledge_revisions').onDelete('RESTRICT'));
 if(!await db.schema.hasTable('knowledge_feedback'))await db.schema.createTable('knowledge_feedback',t=>{
  t.integer('article_id').unsigned().notNullable();t.integer('revision').unsigned().notNullable();t.integer('user_id').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');t.primary(['article_id','revision','user_id']);t.foreign(['article_id','revision'],'fk_kb_feedback_revision').references(['article_id','revision']).inTable('knowledge_revisions').onDelete('RESTRICT');t.boolean('helpful').nullable();t.boolean('resolved').nullable();t.timestamps(true,true);
 });
 if(!await db.schema.hasTable('knowledge_events'))await db.schema.createTable('knowledge_events',t=>{
  t.increments('id').primary();t.integer('article_id').unsigned().notNullable().references('id').inTable('knowledge_articles').onDelete('RESTRICT');t.integer('actor_id').unsigned().nullable().references('id').inTable('users').onDelete('RESTRICT');t.string('event_type',40).notNullable();t.integer('revision').unsigned().notNullable();t.string('note',1000).notNullable().defaultTo('');t.timestamp('created_at').notNullable().defaultTo(db.fn.now());t.index(['article_id','id'],'idx_kb_event_cursor');
 });
 // Existing human-curated guidance is migrated as reviewed content, not demo metrics.
 const guides=[
  ['network','Mạng và VPN','Wi-Fi và VPN','Kiểm tra kết nối an toàn trước khi liên hệ IT.','Kiểm tra máy khác có cùng lỗi; ghi thời điểm, vị trí và phạm vi ảnh hưởng.\nKết nối lại Wi-Fi hoặc VPN trên thiết bị của bạn. Không reset router/switch dùng chung.\nGhi mã lỗi và tạo ticket nếu vẫn lỗi; không gửi khóa hoặc mật khẩu VPN.'],
  ['account','Tài khoản và truy cập','Tài khoản và email','Khôi phục quyền truy cập qua kênh chính thức.','Kiểm tra đúng tài khoản, Caps Lock và mã lỗi; không cung cấp mật khẩu hoặc OTP.\nDùng khôi phục chính thức. Với email đáng ngờ, không mở link hoặc tệp đính kèm.\nNếu thiếu quyền hoặc bị khóa, tạo ticket để IT xác minh.'],
  ['hardware','Thiết bị và ngoại vi','Máy in và thiết bị','Kiểm tra nguồn và kết nối, bảo đảm an toàn thiết bị.','Kiểm tra nguồn, cáp và trạng thái thiết bị mà không tháo máy.\nVới máy in: kiểm tra giấy, hàng đợi và mã lỗi; tránh phần nóng hoặc có điện.\nNgừng sử dụng nếu có mùi khét, pin phồng hoặc chất lỏng; báo IT vị trí thiết bị.'],
  ['software','Ứng dụng và hệ thống','Ứng dụng và máy tính','Thu thập phiên bản, mã lỗi và thử thao tác an toàn.','Lưu công việc trước khi khởi động lại ứng dụng; ghi phiên bản và mã lỗi.\nThử cửa sổ riêng tư nếu lỗi web. Chỉ cập nhật từ nguồn được tổ chức cho phép.\nKhông tắt bảo mật hoặc chạy lệnh quản trị chưa duyệt; che dữ liệu nhạy cảm trong ảnh gửi ticket.'],
 ];
 await db.transaction(async trx=>{
  for(const [slug,name,title,summary,body] of guides){
   await trx('knowledge_categories').insert({slug,name}).onConflict('slug').ignore();const category=await trx('knowledge_categories').where({slug}).first();
   await trx('knowledge_articles').insert({legacy_key:'KB-'+slug,title,summary,body,category_id:category.id,status:'DRAFT'}).onConflict('legacy_key').ignore();const article=await trx('knowledge_articles').where({legacy_key:'KB-'+slug}).first();
   await trx('knowledge_revisions').insert({article_id:article.id,revision:1,title,summary,body,category_id:category.id,audience:'ALL',change_note:'Chuyển hướng dẫn đã kiểm chứng hiện hữu sang database.'}).onConflict(['article_id','revision']).ignore();
   if(article.published_revision==null&&article.current_revision===1&&article.created_by==null)await trx('knowledge_articles').where({id:article.id}).update({status:'PUBLISHED',published_revision:1,published_at:new Date()});
  }
 });
}
export async function down(){throw new Error('Knowledge revisions and feedback must be preserved; use a reviewed forward recovery.');}
