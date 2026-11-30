import { db } from '../db/index.js';

const RULE_COLUMNS = ['id', 'keyword', 'priority', 'is_active', 'created_at', 'updated_at'];

export function listPriorityRules(client = db) {
  return client('priority_rules').select(RULE_COLUMNS).orderBy('id');
}

export function listActivePriorityRules(client = db) {
  return client('priority_rules').where({ is_active: true });
}

export function findPriorityRuleById(id, client = db) {
  return client('priority_rules').where({ id }).first();
}

export function findPriorityRuleByIdForUpdate(id, client = db) {
  return client('priority_rules').where('id', id).forUpdate().first();
}

export async function insertPriorityRule(fields, client = db) {
  const [id] = await client('priority_rules').insert(fields);
  return id;
}

export function updatePriorityRuleById(id, fields, client = db) {
  return client('priority_rules').where('id', id).update(fields);
}

export function deletePriorityRuleById(id, client = db) {
  return client('priority_rules').where('id', id).delete();
}
