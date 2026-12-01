import { STAFF_ROLES } from '../constants/domainConstants.js';
import { db } from '../db/index.js';
import { fail } from '../errors/AppError.js';
import { buildCopilotAdvice } from '../policies/copilotPolicy.js';
import { decideUnit, routingEnabled } from '../policies/routingPolicy.js';
import { proposeTicketSubtasks } from '../policies/subtaskPolicy.js';
import { calculateDeadlines, classifyPriority } from '../policies/ticketPolicy.js';
import { findActiveCategoryById } from '../repositories/categoryRepository.js';
import {
  listActiveSupportUnits,
  listAssignableUnitAgents,
  listCategoryUnitRoutesWithStatus,
} from '../repositories/routingRepository.js';
import { listActivePriorityRules } from '../repositories/ruleRepository.js';
import { findActiveSlaPolicyByPriority } from '../repositories/slaRepository.js';

const parseJson = value => (typeof value === 'string' ? JSON.parse(value) : value);

/**
 * Pure read-only dry-run simulation of Auto-Triage v2, SLA deadlines, and Specialty Routing.
 * Never mutates tickets, memberships, history, notifications, or audit logs.
 */
export async function simulateTicketTriage(
  user,
  { title, description, impact, category_id: categoryId },
  now = new Date(),
  database = db
) {
  if (categoryId !== null && !(await findActiveCategoryById(categoryId, database))) {
    fail(400, 'Invalid category', 'INVALID_INPUT');
  }

  const [rules, isRoutingOn] = await Promise.all([
    listActivePriorityRules(database),
    Promise.resolve(routingEnabled()),
  ]);

  const decision = classifyPriority({ title, description, impact }, rules);
  const policy = await findActiveSlaPolicyByPriority(decision.priority, database);
  const deadlines = policy ? calculateDeadlines(now, policy) : null;

  let routingPreview = { enabled: isRoutingOn };
  let proposedSubtasks = [];
  if (isRoutingOn) {
    const [routeRows, units] = await Promise.all([
      listCategoryUnitRoutesWithStatus(database),
      listActiveSupportUnits(database),
    ]);
    const unitById = new Map(units.map(u => [u.id, u]));
    const parsedRoutesWithUnitNames = routeRows.map(row => {
      const unit = unitById.get(row.unit_id);
      return {
        ...row,
        unit_code: row.unit_code || unit?.code || null,
        unit_name: row.unit_name || unit?.name || null,
        keywords: parseJson(row.keywords),
      };
    });
    const unitDecision = decideUnit(
      { title, description, category_id: categoryId },
      parsedRoutesWithUnitNames
    );
    proposedSubtasks = proposeTicketSubtasks(
      { title, description },
      parsedRoutesWithUnitNames
    );
    const matchedUnit = unitDecision.unit_id
      ? unitById.get(unitDecision.unit_id) || null
      : null;
    const assignableAgents = unitDecision.unit_id
      ? await listAssignableUnitAgents(unitDecision.unit_id, user.id, database)
      : [];
    const routingStatus = !unitDecision.unit_id
      ? 'REVIEW_REQUIRED'
      : assignableAgents.length > 0
        ? 'ASSIGNED'
        : 'TEAM_QUEUE';

    const isStaff = STAFF_ROLES.includes(user.role);
    routingPreview = {
      enabled: true,
      owner_unit_id: unitDecision.unit_id,
      owner_unit_code: matchedUnit?.code || null,
      owner_unit_name: matchedUnit?.name || null,
      inferred_category_id: categoryId ?? unitDecision.category_id ?? null,
      routing_status: routingStatus,
      reason: unitDecision.reason,
      ...(isStaff
        ? {
            matched_unit_ids: unitDecision.matched_unit_ids,
            eligible_agent_count: assignableAgents.length,
          }
        : {}),
    };
  }

  const slaPreview = policy
    ? {
        policy_active: true,
        response_minutes: Number(policy.response_minutes),
        resolution_minutes: Number(policy.resolution_minutes),
        response_deadline_at: deadlines.response_deadline_at.toISOString(),
        resolution_deadline_at: deadlines.resolution_deadline_at.toISOString(),
      }
    : {
        policy_active: false,
        response_minutes: null,
        resolution_minutes: null,
        response_deadline_at: null,
        resolution_deadline_at: null,
      };

  const copilotAdvice = buildCopilotAdvice(
    { title, description, impact },
    {
      priority: decision.priority,
      priority_evidence: decision.evidence,
      sla_preview: slaPreview,
      routing_preview: routingPreview,
      proposed_subtasks: proposedSubtasks,
    }
  );

  return {
    simulated_at: now.toISOString(),
    priority: decision.priority,
    priority_reason: decision.reason,
    priority_evidence: decision.evidence,
    sla_preview: slaPreview,
    routing_preview: routingPreview,
    proposed_subtasks: proposedSubtasks,
    copilot_advice: copilotAdvice,
  };
}
