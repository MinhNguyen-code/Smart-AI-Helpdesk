import { PRIORITY_LEVELS } from '../constants/domainConstants.js';
import { fail } from '../errors/AppError.js';
import { normalizePhrase } from '../policies/ticketPolicy.js';

export function validateRuleInput(body = {}) {
  const keyword = typeof body.keyword === 'string' ? body.keyword.trim() : '';
  const normalized = normalizePhrase(keyword);
  if (
    !keyword ||
    keyword.length > 200 ||
    !normalized ||
    normalized.length > 200 ||
    !PRIORITY_LEVELS.includes(body.priority) ||
    typeof body.is_active !== 'boolean'
  ) {
    fail(400, 'Invalid rule fields');
  }
  return {
    keyword,
    normalized_keyword: normalized,
    priority: body.priority,
    is_active: body.is_active,
  };
}

export function validateSlaPolicyInput(priorityParam, body = {}) {
  const priority = priorityParam;
  const response = body.response_minutes;
  const resolution = body.resolution_minutes;
  if (
    !PRIORITY_LEVELS.includes(priority) ||
    !Number.isSafeInteger(response) ||
    response < 1 ||
    response > 43200 ||
    !Number.isSafeInteger(resolution) ||
    resolution < response ||
    resolution > 43200 ||
    typeof body.is_active !== 'boolean'
  ) {
    fail(400, 'Invalid SLA policy');
  }
  return {
    priority,
    response_minutes: response,
    resolution_minutes: resolution,
    is_active: body.is_active,
  };
}
