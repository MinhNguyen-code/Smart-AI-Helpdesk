import { PRIORITY_LEVELS } from '../constants/domainConstants.js';
import { db } from '../db/index.js';

export function listSlaPolicies(levels = PRIORITY_LEVELS, client = db) {
  return client('sla_policies')
    .whereIn('priority', levels)
    .select('id', 'priority', 'response_minutes', 'resolution_minutes', 'is_active')
    .orderBy('priority');
}

export function findActiveSlaPolicyByPriority(priority, client = db) {
  return client('sla_policies').where({ priority, is_active: true }).first();
}

export function findSlaPolicyByPriorityForUpdate(priority, client = db) {
  return client('sla_policies').where({ priority }).forUpdate().first();
}

export function findSlaPolicyById(id, client = db) {
  return client('sla_policies').where('id', id).first();
}

export function updateSlaPolicyById(id, fields, client = db) {
  return client('sla_policies').where('id', id).update(fields);
}
