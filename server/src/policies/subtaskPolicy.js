import {
  ROUTING_DEFAULTS,
  ROUTING_NEGATION_PREFIXES,
  STATUS_TRANSITIONS,
} from '../constants/domainConstants.js';
import { AppError } from '../errors/AppError.js';
import { normalizePhrase } from './ticketPolicy.js';

export function canCreateSubtask(user, parentTicket, isOwnerUnitMember = false) {
  if (!user || !parentTicket) return false;
  if(['PENDING','REJECTED'].includes(parentTicket.approval_status))return false;
  if (parentTicket.status === 'RESOLVED' || parentTicket.status === 'CLOSED') return false;
  if (user.role === 'ADMIN') return true;
  if (user.role !== 'IT_AGENT' || user.id === parentTicket.reporter_id) return false;
  return parentTicket.assignee_id === user.id || Boolean(isOwnerUnitMember);
}

export function canUpdateSubtask(user, subtask, parentTicket, isSubtaskUnitMember = false) {
  if (!user || !subtask || !parentTicket) return false;
  if(['PENDING','REJECTED'].includes(parentTicket.approval_status))return false;
  if (parentTicket.status === 'RESOLVED' || parentTicket.status === 'CLOSED') return false;
  if (user.role === 'ADMIN') return true;
  if (user.role !== 'IT_AGENT' || user.id === parentTicket.reporter_id) return false;
  if (subtask.assignee_id != null) {
    return subtask.assignee_id === user.id;
  }
  return Boolean(isSubtaskUnitMember);
}

export function assertSubtaskStatusTransition(from, to) {
  if (!Object.hasOwn(STATUS_TRANSITIONS, from) || STATUS_TRANSITIONS[from] !== to) {
    throw new AppError(409, 'Invalid subtask status transition', 'INVALID_SUBTASK_TRANSITION');
  }
}

export function assertParentCanResolveWithSubtasks(subtasks = []) {
  const openCount = subtasks.filter(task => task.status !== 'RESOLVED').length;
  if (openCount > 0) {
    throw new AppError(
      409,
      'Không thể hoàn tất ticket chính khi còn nhiệm vụ phối hợp chưa hoàn thành.',
      'OPEN_SUBTASKS_REMAIN'
    );
  }
}

export function summarizeSubtasks(subtasks = []) {
  const total = subtasks.length;
  const completed = subtasks.filter(task => task.status === 'RESOLVED').length;
  const inProgress = subtasks.filter(task => task.status === 'IN_PROGRESS').length;
  const open = subtasks.filter(task => task.status === 'OPEN').length;
  return {
    total,
    completed,
    in_progress: inProgress,
    open,
    all_completed: total > 0 && completed === total,
  };
}

export function presentSubtaskForReporter(subtask) {
  return {
    id: subtask.id,
    ticket_id: subtask.ticket_id,
    unit_id: subtask.unit_id,
    unit_name: subtask.unit_name || null,
    unit_code: subtask.unit_code || null,
    title: subtask.title,
    status: subtask.status,
    resolved_at: subtask.resolved_at || null,
    created_at: subtask.created_at,
    updated_at: subtask.updated_at,
  };
}

function extractClauses(...texts) {
  const result = [];
  for (const raw of texts) {
    const parts = String(raw ?? '')
      .split(/[.!?;,\n]+|\s+(?:nhưng|nhung|mà|và|va)\s+/iu)
      .map(part => part.trim())
      .filter(Boolean);
    for (const part of parts) {
      const normalized = normalizePhrase(part);
      if (normalized) {
        result.push({ raw: part, normalized });
      }
    }
  }
  return result;
}

function clauseMatchesKeyword(normalizedClause, normalizedKeyword) {
  if (!normalizedClause || !normalizedKeyword) return false;
  for (const neg of ROUTING_NEGATION_PREFIXES) {
    if (
      normalizedClause === neg ||
      normalizedClause.startsWith(`${neg} `) ||
      normalizedClause.endsWith(` ${neg}`)
    ) {
      return false;
    }
  }
  const padded = ` ${normalizedClause} `;
  const needle = ` ${normalizedKeyword} `;
  let at = 0;
  while ((at = padded.indexOf(needle, at)) >= 0) {
    const before = padded.slice(0, at).trim();
    const after = padded.slice(at + needle.length).trim();
    const isNegatedBefore = ROUTING_NEGATION_PREFIXES.some(
      neg => before === neg || before.endsWith(` ${neg}`)
    );
    const isNegatedAfter = ROUTING_NEGATION_PREFIXES.some(
      neg => after === neg || after.startsWith(`${neg} `)
    );
    if (!isNegatedBefore && !isNegatedAfter) {
      return true;
    }
    at += needle.length - 1;
  }
  return false;
}

function resolveUnitMeta(route) {
  const fallback =
    ROUTING_DEFAULTS.find(
      item =>
        (route.unit_code && item.code === route.unit_code) ||
        (route.unit_name && item.name === route.unit_name)
    ) ||
    ROUTING_DEFAULTS[(Number(route.unit_id) || 1) - 1] ||
    null;

  return {
    unit_code: route.unit_code || fallback?.code || `UNIT_${route.unit_id}`,
    unit_name: route.unit_name || fallback?.name || `Đơn vị #${route.unit_id}`,
  };
}

export function proposeTicketSubtasks({ title, description } = {}, routes = []) {
  const activeRoutes = (Array.isArray(routes) ? routes : []).filter(
    route => Boolean(route?.unit_active) && Boolean(route?.category_active)
  );
  if (activeRoutes.length === 0) return [];

  const clauses = extractClauses(title, description);
  if (clauses.length === 0) return [];

  const byUnitId = new Map();

  for (const route of activeRoutes) {
    const rawKeywords = Array.isArray(route.keywords)
      ? route.keywords
      : typeof route.keywords === 'string'
        ? JSON.parse(route.keywords)
        : [];
    const { unit_code, unit_name } = resolveUnitMeta(route);

    for (const rawWord of rawKeywords) {
      const keyword = normalizePhrase(rawWord);
      if (!keyword) continue;

      for (const clause of clauses) {
        if (clauseMatchesKeyword(clause.normalized, keyword)) {
          let entry = byUnitId.get(route.unit_id);
          if (!entry) {
            entry = {
              unit_id: route.unit_id,
              unit_code,
              unit_name,
              category_id: route.category_id ?? null,
              matched_keywords: [],
              matched_clauses: [],
            };
            byUnitId.set(route.unit_id, entry);
          }
          const displayKeyword = String(rawWord).trim();
          if (!entry.matched_keywords.includes(displayKeyword)) {
            entry.matched_keywords.push(displayKeyword);
          }
          if (!entry.matched_clauses.includes(clause.raw)) {
            entry.matched_clauses.push(clause.raw);
          }
        }
      }
    }
  }

  return [...byUnitId.values()].map(entry => {
    const clauseSummary = entry.matched_clauses[0] || entry.matched_keywords.join(', ');
    const taskTitle = `[${entry.unit_name}] Xử lý: ${clauseSummary}`.slice(0, 160);
    const taskDescription = `Phân rã tự động theo từ khóa (${entry.matched_keywords.join(', ')}) từ nội dung: ${entry.matched_clauses.join('; ')}`;
    return {
      unit_id: entry.unit_id,
      unit_code: entry.unit_code,
      unit_name: entry.unit_name,
      category_id: entry.category_id,
      matched_keywords: entry.matched_keywords,
      title: taskTitle,
      description: taskDescription,
    };
  });
}
