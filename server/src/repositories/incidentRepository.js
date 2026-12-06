import {db} from '../db/index.js';

export function activeUnitIds(user,database=db) {
  return database('support_unit_memberships as member').join('support_units as unit','unit.id','member.unit_id')
    .where({'member.user_id':user.id,'unit.is_active':true}).select('unit.id');
}
export function visibleIncidentRecords(user,database=db) {
  const query=database('incident_records as r');
  if (user.role==='ADMIN') return query;
  if (user.role!=='IT_AGENT') return query.whereRaw('1=0');
  return query.where(scope=>scope.where(own=>own.whereNull('r.owner_unit_id').where('r.owner_id',user.id))
    .orWhereIn('r.owner_unit_id',activeUnitIds(user,database)));
}
// Private investigation reads match routing can_read_internal and the legacy assignee rule.
// A shared queue or reporter read never authorizes private work/location context.
export function internalIncidentTickets(user,database=db) {
  const query=database('tickets');
  if (user.role==='ADMIN') return query;
  if (user.role!=='IT_AGENT') return query.whereRaw('1=0');
  return query.whereNot('tickets.reporter_id',user.id).where(scope=>scope
    .where(routed=>routed.whereNotNull('tickets.routing_status').whereIn('tickets.owner_unit_id',activeUnitIds(user,database)))
    .orWhere(legacy=>legacy.whereNull('tickets.routing_status').where('tickets.assignee_id',user.id)));
}
