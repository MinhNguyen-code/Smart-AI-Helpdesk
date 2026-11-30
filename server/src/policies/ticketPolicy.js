import {
  IMPACT_LEVELS,
  LEGACY_PRIORITY_MAP,
  PRIORITY_LEVELS,
  STATUS_TRANSITIONS,
  VIETNAMESE_NEGATION_PREFIXES,
} from '../constants/domainConstants.js';
import { AppError } from '../errors/AppError.js';

const impacts = new Set(IMPACT_LEVELS);

export function normalizePhrase(value) {
  return String(value)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function hasUnnegatedOccurrence({ field, clauses }, keyword) {
  if (!field.includes(` ${keyword} `)) return false;
  // Check short clauses separately so a negation in the previous sentence cannot
  // suppress a real incident in the next one. Retain legacy cross-clause matches.
  let foundWithinClause = false;
  for (const clause of clauses) {
    const padded = ` ${clause} `;
    let from = 0;
    while ((from = padded.indexOf(` ${keyword} `, from)) !== -1) {
      foundWithinClause = true;
      const before = padded.slice(0, from).trim();
      if (!VIETNAMESE_NEGATION_PREFIXES.some(prefix => before === prefix || before.endsWith(` ${prefix}`))) {
        return true;
      }
      from += keyword.length + 2;
    }
  }
  return !foundWithinClause;
}

export function classifyPriority({ title, description, impact }, rules) {
  if (!impacts.has(impact)) throw new Error('Invalid impact');
  const fields = [title, description].map(value => ({
    field: ` ${normalizePhrase(value)} `,
    clauses: String(value).split(/[.!?;\n]+/u).map(normalizePhrase),
  }));
  const matches = rules
    .filter(rule => {
      const keyword = normalizePhrase(rule.keyword);
      return Boolean(rule.is_active) && keyword.length > 0 && fields.some(field => hasUnnegatedOccurrence(field, keyword));
    })
    .map(rule => ({ id: rule.id, keyword: rule.keyword, priority: rule.priority }));
  const organizationImpact = impact === 'organization';
  const levels = matches
    .map(rule => LEGACY_PRIORITY_MAP[rule.priority] || rule.priority)
    .filter(level => PRIORITY_LEVELS.includes(level));
  const matchedPriority = levels.sort()[0] || 'P3';
  return {
    priority: organizationImpact ? 'P1' : matchedPriority,
    evidence: { version: 1, impact, matches },
    reason: organizationImpact
      ? 'Ảnh hưởng toàn tổ chức'
      : levels.length
        ? 'Khớp quy tắc ưu tiên'
        : 'Ưu tiên mặc định P3',
  };
}

export function calculateDeadlines(createdAt, policy) {
  const created = new Date(createdAt);
  if (!Number.isFinite(created.getTime()) || !policy || !policy.is_active) {
    throw new Error('Valid creation time and active SLA policy required');
  }
  const response = Number(policy.response_minutes);
  const resolution = Number(policy.resolution_minutes);
  if (!Number.isSafeInteger(response) || response <= 0 || !Number.isSafeInteger(resolution) || resolution < response) {
    throw new Error('Invalid SLA targets');
  }
  const responseDeadline = new Date(created.getTime() + response * 60000);
  const resolutionDeadline = new Date(created.getTime() + resolution * 60000);
  if (!Number.isFinite(resolutionDeadline.getTime())) throw new Error('SLA deadline overflow');
  return { response_deadline_at: responseDeadline, resolution_deadline_at: resolutionDeadline };
}

export function assertStatusTransition(from, to) {
  if (!Object.hasOwn(STATUS_TRANSITIONS, from) || STATUS_TRANSITIONS[from] !== to) {
    throw new AppError(409, 'Invalid ticket status transition', 'INVALID_TRANSITION');
  }
}
