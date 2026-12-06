import {db} from '../db/index.js';
export function visibleItServices(user,client=db,alias='s'){
 const query=client('it_services as '+alias).where(alias+'.is_active',true);
 if(user.role==='END_USER')query.where(alias+'.audience','ALL');
 return query;
}
export function serviceNoticeScope(query,user,client=db){
 return query.where(scope=>scope.whereNull('it_service_id').orWhereExists(visibleItServices(user,client,'visible_service').join('service_subscriptions as sub','sub.service_id','visible_service.id').where('sub.user_id',user.id).where('sub.is_active',true).whereColumn('visible_service.id','notifications.it_service_id').whereColumn('sub.subscription_key','notifications.service_subscription_key').select(client.raw('1'))));
}
export function serviceProjection(query,user,client=db){
 return query.leftJoin('support_units as unit','unit.id','s.unit_id').leftJoin('users as confirmer','confirmer.id','s.confirmed_by').leftJoin('service_subscriptions as own',join=>join.on('own.service_id','=','s.id').andOnVal('own.user_id','=',user.id)).select('s.id','s.name','s.description','s.diagnostic_category','s.audience','s.is_active','s.status','s.status_note','s.unit_id','s.confirmed_at','s.version','s.updated_at','unit.name as unit_name','confirmer.full_name as confirmed_by_name','own.is_active as subscribed');
}
