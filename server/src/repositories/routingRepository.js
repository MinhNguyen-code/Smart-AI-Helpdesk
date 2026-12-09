import { db } from '../db/index.js';

export function findRoutingSettings(client = db) {
  return client('routing_settings').where('id', 1).first();
}

export function findRoutingSettingsForUpdate(client = db) {
  return client('routing_settings').where('id', 1).forUpdate().first();
}

export function updateRoutingSettings(fields, client = db) {
  return client('routing_settings').where('id', 1).update(fields);
}

export function listActiveSupportUnits(client = db) {
  return client('support_units').where({ is_active: true }).select('id', 'code', 'name').orderBy('code');
}

export function listAllSupportUnits(client = db) {
  return client('support_units').orderBy('id');
}

export function findActiveSupportUnitById(id, client = db) {
  return client('support_units').where({ id, is_active: true }).first();
}

export function findSupportUnitById(id, columns = ['name', 'code'], client = db) {
  return client('support_units').where('id', id).select(columns).first();
}

export function findSupportUnitByCode(code, client = db) {
  return client('support_units').where('code', code).first();
}

export function upsertSupportUnit(row, client = db) {
  return client('support_units')
    .insert({ code: row.code, name: row.name.trim(), is_active: row.is_active })
    .onConflict('code')
    .merge({ name: row.name.trim(), is_active: row.is_active, updated_at: new Date() });
}

export function listUnitMemberships(client = db) {
  return client('support_unit_memberships').select('unit_id', 'user_id', 'is_available');
}

export function listNamedUnitMemberships(client = db) {
  return client('support_unit_memberships as member')
    .join('users as user', 'user.id', 'member.user_id')
    .select('member.unit_id', 'member.user_id', 'member.is_available', 'user.full_name');
}

export function findUnitMembership(unitId, userId, lock = false, client = db) {
  const query = client('support_unit_memberships').where({ unit_id: unitId, user_id: userId });
  if (lock) query.forShare();
  return query.first();
}

export function listUnitCandidatesForUpdate(unitId, client = db) {
  return client('support_unit_memberships as member')
    .join('users as agent', 'agent.id', 'member.user_id')
    .where('member.unit_id', unitId)
    .where('agent.role', 'IT_AGENT')
    .where('agent.is_active', true)
    .select('agent.id', 'agent.role', 'agent.is_active', 'member.is_available', 'member.last_assigned_at')
    .orderBy('agent.id')
    .forUpdate();
}

export function updateMemberLastAssignedAt(userId, at = new Date(), client = db) {
  return client('support_unit_memberships').where('user_id', userId).update({ last_assigned_at: at });
}

export function deleteRemovedUnitMemberships(unitId, keepUserIds = [], client = db) {
  const query = client('support_unit_memberships').where('unit_id', unitId);
  if (keepUserIds.length) query.whereNotIn('user_id', keepUserIds);
  return query.delete();
}

export function upsertUnitMembership(unitId, member, client = db) {
  return client('support_unit_memberships')
    .insert({ unit_id: unitId, user_id: member.user_id, is_available: member.is_available })
    .onConflict(['unit_id', 'user_id'])
    .merge({ is_available: member.is_available });
}

export function listAgentActiveUnitMemberships(userId, client = db) {
  return client('support_unit_memberships as member')
    .join('support_units as unit', 'unit.id', 'member.unit_id')
    .where({ 'member.user_id': userId, 'unit.is_active': true })
    .select('unit.id', 'unit.name', 'member.is_available')
    .orderBy('unit.id');
}

export function updateUnitMemberAvailability(unitId, userId, isAvailable, client = db) {
  return client('support_unit_memberships')
    .where({ unit_id: unitId, user_id: userId })
    .update({ is_available: isAvailable });
}

export function listAssignableUnitAgents(unitId, excludeUserId, client = db) {
  return client('support_unit_memberships as member')
    .join('users as agent', 'agent.id', 'member.user_id')
    .where({
      'member.unit_id': unitId,
      'member.is_available': true,
      'agent.is_active': true,
      'agent.role': 'IT_AGENT',
    })
    .whereNot('agent.id', excludeUserId)
    .select('agent.id', 'agent.full_name')
    .orderBy('agent.id');
}

export function listRoutingUnitsByIds(unitIds,client=db){return client('support_units').whereIn('id',unitIds).select('id','name','code');}
export function listRoutingMembershipsForUser(userId,unitIds,client=db){return client('support_unit_memberships').where('user_id',userId).whereIn('unit_id',unitIds).select('unit_id');}
export function listAssignableAgentsByUnits(unitIds,client=db){return client('support_unit_memberships as member').join('users as agent','agent.id','member.user_id').whereIn('member.unit_id',unitIds).where({'member.is_available':true,'agent.is_active':true,'agent.role':'IT_AGENT'}).select('member.unit_id','agent.id','agent.full_name').orderBy('agent.id');}

export function pluckUnitRecipientAgentIds(unitId, assigneeId = null, client = db) {
  const query = client('support_unit_memberships as member')
    .join('users as agent', 'agent.id', 'member.user_id')
    .where({ 'member.unit_id': unitId, 'agent.role': 'IT_AGENT', 'agent.is_active': true });
  if (assigneeId) query.where('agent.id', assigneeId);
  else query.where('member.is_available', true);
  return query.pluck('agent.id');
}

export function listCategoryUnitRoutesWithStatus(client = db) {
  return client('category_unit_routes as route')
    .join('categories as category', 'category.id', 'route.category_id')
    .join('support_units as unit', 'unit.id', 'route.unit_id')
    .select('route.*', 'unit.is_active as unit_active', 'category.is_active as category_active');
}

export function listCategoryUnitRoutes(client = db) {
  return client('category_unit_routes');
}

export function clearCategoryUnitRoutes(client = db) {
  return client('category_unit_routes').delete();
}

export function insertCategoryUnitRoute(fields, client = db) {
  return client('category_unit_routes').insert(fields);
}
