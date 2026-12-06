const content=['title','summary','body','category_id','audience'];
export const revisionFields=(row,actor,note='')=>({...Object.fromEntries(content.map(key=>[key,row[key]])),article_id:row.id,revision:row.current_revision,changed_by:actor.id,change_note:note});
export function publishedQuery(db,user){
 const query=db('knowledge_articles as a').join('knowledge_revisions as r',function(){this.on('r.article_id','=','a.id').andOn('r.revision','=','a.published_revision');}).join('knowledge_categories as c','c.id','r.category_id').whereNot('a.status','ARCHIVED').where('c.is_active',true);
 if(user.role==='END_USER')query.where('r.audience','ALL');
 return query;
}
export const publicColumns=['a.id','r.title','r.summary','r.body','r.category_id','c.name as category_name','r.audience','r.revision as version','a.published_at'];
export function filterKnowledge(query,options,alias='r'){
 if(options.category_id)query.where(`${alias}.category_id`,options.category_id);
 if(options.search){const pattern='%'+options.search.replace(/[\\%_]/g,'\\$&')+'%';query.where(q=>q.where(`${alias}.title`,'like',pattern).orWhere(`${alias}.summary`,'like',pattern).orWhere(`${alias}.body`,'like',pattern));}
 return query;
}
