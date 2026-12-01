import {
  createRule,
  deleteRule,
  getRules,
  updateRule,
} from '../services/ruleService.js';
import {
  getSlaPolicies,
  updateSlaPolicy,
} from '../services/slaService.js';
import {
  validateRuleInput,
  validateSlaPolicyInput,
} from '../validators/ruleValidator.js';

export async function handleListRules(req, res) {
  res.json(await getRules());
}

export async function handleCreateRule(req, res) {
  const fields = validateRuleInput(req.body);
  const rule = await createRule(fields, req.user.id);
  res.status(201).json(rule);
}

export async function handleUpdateRule(req, res) {
  const fields = validateRuleInput(req.body);
  const rule = await updateRule(req.params.id, fields, req.user.id);
  res.json(rule);
}

export async function handleDeleteRule(req, res) {
  await deleteRule(req.params.id, req.user.id);
  res.status(204).end();
}

export async function handleListSlaPolicies(req, res) {
  res.json(await getSlaPolicies());
}

export async function handleUpdateSlaPolicy(req, res) {
  const fields = validateSlaPolicyInput(req.params.priority, req.body);
  const policy = await updateSlaPolicy(fields, req.user.id);
  res.json(policy);
}
