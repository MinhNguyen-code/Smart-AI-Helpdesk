import { db } from '../db/index.js';
import { fail } from '../errors/AppError.js';
import { insertAuditLog } from '../repositories/auditRepository.js';
import {
  deletePriorityRuleById,
  findPriorityRuleById,
  findPriorityRuleByIdForUpdate,
  insertPriorityRule,
  listPriorityRules,
  updatePriorityRuleById,
} from '../repositories/ruleRepository.js';

export const presentRule = ({ id, keyword, priority, is_active, created_at, updated_at }) => ({
  id,
  keyword,
  priority,
  is_active,
  created_at,
  updated_at,
});

export function getRules(database = db) {
  return listPriorityRules(database);
}

export async function createRule(fields, actorId, database = db) {
  try {
    const rule = await database.transaction(async trx => {
      const id = await insertPriorityRule(fields, trx);
      await insertAuditLog(
        {
          actor_id: actorId,
          action: 'RULE_CREATED',
          entity_type: 'priority_rule',
          entity_id: String(id),
        },
        trx
      );
      return findPriorityRuleById(id, trx);
    });
    return presentRule(rule);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') fail(409, 'Keyword already exists');
    throw error;
  }
}

export async function updateRule(ruleId, fields, actorId, database = db) {
  try {
    const rule = await database.transaction(async trx => {
      const before = await findPriorityRuleByIdForUpdate(ruleId, trx);
      if (!before) fail(404, 'Rule not found');
      await updatePriorityRuleById(before.id, { ...fields, updated_at: new Date() }, trx);
      await insertAuditLog(
        {
          actor_id: actorId,
          action: 'RULE_UPDATED',
          entity_type: 'priority_rule',
          entity_id: String(before.id),
        },
        trx
      );
      return findPriorityRuleById(before.id, trx);
    });
    return presentRule(rule);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') fail(409, 'Keyword already exists');
    throw error;
  }
}

export async function deleteRule(ruleId, actorId, database = db) {
  await database.transaction(async trx => {
    const rule = await findPriorityRuleByIdForUpdate(ruleId, trx);
    if (!rule) fail(404, 'Rule not found');
    await deletePriorityRuleById(rule.id, trx);
    await insertAuditLog(
      {
        actor_id: actorId,
        action: 'RULE_DELETED',
        entity_type: 'priority_rule',
        entity_id: String(rule.id),
        safe_metadata: { keyword: rule.keyword },
      },
      trx
    );
  });
}
