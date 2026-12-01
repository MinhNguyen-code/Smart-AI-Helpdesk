import { STAFF_ROLES } from '../constants/domainConstants.js';
import { db } from '../db/index.js';
import {
  chooseAgent,
  decideUnit,
  hasRouting,
  routingDefaults,
  routingEnabled,
  routingError,
} from '../policies/routingPolicy.js';
import { insertAuditLog } from '../repositories/auditRepository.js';
import {
  findActiveCategoryById,
  listActiveCategories,
} from '../repositories/categoryRepository.js';
import { insertTicketHistory } from '../repositories/historyRepository.js';
import {
  clearCategoryUnitRoutes,
  deleteRemovedUnitMemberships,
  findActiveSupportUnitById,
  findRoutingSettings,
  findRoutingSettingsForUpdate,
  findSupportUnitByCode,
  findSupportUnitById,
  findUnitMembership,
  insertCategoryUnitRoute,
  listActiveSupportUnits,
  listAgentActiveUnitMemberships,
  listAllSupportUnits,
  listAssignableUnitAgents,
  listCategoryUnitRoutes,
  listCategoryUnitRoutesWithStatus,
  listUnitCandidatesForUpdate,
  listUnitMemberships,
  pluckUnitRecipientAgentIds,
  updateMemberLastAssignedAt,
  updateRoutingSettings,
  updateUnitMemberAvailability,
  upsertSupportUnit,
  upsertUnitMembership,
} from '../repositories/routingRepository.js';
import {
  countAgentOpenTickets,
  countAllOpenAssignedTicketsByAssignee,
  countOpenTicketsByAssigneeIds,
  findTicketById,
  findTicketByIdForUpdate,
  listActiveTicketsForUnit,
  updateTicketById,
} from '../repositories/ticketRepository.js';
import {
  findActiveItAgentById,
  findActiveUserById,
  findActiveUserForShare,
  findUserFullNameById,
  listActiveItAgents,
  pluckActiveAdminIds,
} from '../repositories/userRepository.js';
import { validateRoutingSettingsVersion } from '../validators/routingValidator.js';
import { createNotifications } from './notificationService.js';

const parse = value => (typeof value === 'string' ? JSON.parse(value) : value);

export const routingTransaction = (database, action) =>
  database.transaction(action, { isolationLevel: 'read committed' });

export function assertRoutingEnabled() {
  if (!routingEnabled()) {
    throw routingError(503, 'ROUTING_DISABLED', 'Phân tuyến chưa được kích hoạt.');
  }
}

export function assertAdminRole(user) {
  if (user.role !== 'ADMIN') {
    throw routingError(403, 'ADMIN_REQUIRED', 'Chỉ quản trị viên được thay đổi phân tuyến.');
  }
}

export async function resolveRoutingActor(userId, database = db) {
  const user = await findActiveUserById(userId, null, database);
  if (!user) throw routingError(401, 'ACCOUNT_INACTIVE', 'Tài khoản không hoạt động.');
  return user;
}

export async function lockRouting(database) {
  // A single configuration row serializes allocation and configuration changes.
  // READ COMMITTED makes workload reads after this lock reflect the last commit.
  const settings = await findRoutingSettingsForUpdate(database);
  if (!settings) throw routingError(503, 'ROUTING_NOT_READY', 'Phân tuyến chưa được thiết lập.');
  return settings;
}

export async function allocateAgent(trx, unitId, reporterId, settings, explicit, exceptTicketId) {
  const unit = await findActiveSupportUnitById(unitId, trx);
  if (!unit) throw routingError(400, 'INVALID_UNIT', 'Nhóm phụ trách không hoạt động.');
  const candidates = await listUnitCandidatesForUpdate(unitId, trx);
  const workloads = await countOpenTicketsByAssigneeIds(
    candidates.map(agent => agent.id),
    exceptTicketId,
    trx
  );
  const counts = new Map(workloads.map(row => [row.assignee_id, Number(row.count)]));
  const eligible = candidates.filter(
    agent =>
      agent.id !== reporterId &&
      agent.is_available &&
      (counts.get(agent.id) || 0) < settings.max_open_per_agent
  );
  const selected =
    explicit === undefined
      ? settings.auto_assign && chooseAgent(candidates, counts, settings.max_open_per_agent, reporterId)
      : eligible.find(agent => agent.id === explicit);
  if (explicit !== undefined && !selected) {
    throw routingError(409, 'AGENT_NOT_ELIGIBLE', 'Kỹ thuật viên phải thuộc nhóm, đang nhận việc và còn sức chứa.');
  }
  if (selected) await updateMemberLastAssignedAt(selected.id, new Date(), trx);
  return {
    assignee_id: selected?.id || null,
    load_before: selected ? counts.get(selected.id) || 0 : null,
  };
}

export async function initialRouting(trx, fields, reporterId) {
  if (!routingEnabled()) return {};
  const settings = await lockRouting(trx);
  const rows = await listCategoryUnitRoutesWithStatus(trx);
  const decision = decideUnit(fields, rows.map(row => ({ ...row, keywords: parse(row.keywords) })));
  const allocation = decision.unit_id
    ? await allocateAgent(trx, decision.unit_id, reporterId, settings)
    : { assignee_id: null, load_before: null };
  return {
    owner_unit_id: decision.unit_id,
    assignee_id: allocation.assignee_id,
    ...(fields.category_id == null ? { category_id: decision.category_id ?? null } : {}),
    routing_status: !decision.unit_id
      ? 'REVIEW_REQUIRED'
      : allocation.assignee_id
        ? 'ASSIGNED'
        : 'TEAM_QUEUE',
    routing_evidence: JSON.stringify({
      version: 1,
      configuration_version: settings.version,
      ...decision,
      ...allocation,
      capacity: settings.max_open_per_agent,
      policy: 'least_open_then_oldest_assignment',
    }),
  };
}

export async function ticketRoutingPermissions(database, user, ticket, lock = false) {
  if (!hasRouting(ticket)) return null;
  const member =
    user.role === 'IT_AGENT' && ticket.owner_unit_id
      ? await findUnitMembership(ticket.owner_unit_id, user.id, lock, database)
      : null;
  const reporter = ticket.reporter_id === user.id;
  const admin = user.role === 'ADMIN';
  const activeTicket = !['RESOLVED', 'CLOSED'].includes(ticket.status);
  return {
    can_handle: admin || Boolean(member && !reporter && ticket.assignee_id === user.id),
    can_assign: activeTicket && (admin || Boolean(member && !reporter && !ticket.assignee_id)),
    can_attach: reporter || admin || Boolean(member && ticket.assignee_id === user.id),
    can_internal: admin || Boolean(member && !reporter && ticket.assignee_id === user.id),
    can_read_internal: admin || Boolean(member && !reporter),
    can_route: admin && routingEnabled() && activeTicket,
  };
}

export async function requireTicketAction(database, user, ticket, action, visibility) {
  if (!hasRouting(ticket)) return;
  const current = await findActiveUserForShare(user.id, {}, database);
  if (!current) throw routingError(401, 'ACCOUNT_INACTIVE', 'Tài khoản không hoạt động.');
  const permissions = await ticketRoutingPermissions(database, current, ticket, true);
  const reporter = ticket.reporter_id === user.id;
  const allowed =
    action === 'reply'
      ? visibility === 'internal'
        ? permissions.can_internal
        : reporter || permissions.can_handle
      : action === 'attach'
        ? permissions.can_attach
        : action === 'assign'
          ? permissions.can_assign
          : permissions.can_handle;
  if (!allowed) {
    throw routingError(
      403,
      'ROUTING_ACTION_FORBIDDEN',
      'Chỉ người phụ trách trong nhóm hoặc quản trị viên được xử lý ticket này.'
    );
  }
}

export async function routingRecipients(database, ticket) {
  const admins = await pluckActiveAdminIds(database);
  if (!ticket.owner_unit_id) return admins;
  const agents = await pluckUnitRecipientAgentIds(ticket.owner_unit_id, ticket.assignee_id, database);
  return [...new Set([...admins, ...agents])].filter(id => id !== ticket.reporter_id);
}

export async function presentRouting(database, user, ticket, loads) {
  const permissions = await ticketRoutingPermissions(database, user, ticket);
  if (!permissions) {
    return routingEnabled() && user.role === 'ADMIN' && !['RESOLVED', 'CLOSED'].includes(ticket.status)
      ? { ...ticket, can_route_legacy: true }
      : ticket;
  }
  const unit =
    ticket.owner_unit_id && (await findSupportUnitById(ticket.owner_unit_id, ['name', 'code'], database));
  const result = {
    ...ticket,
    owner_unit_name: unit?.name || null,
    owner_unit_code: unit?.code || null,
    routing_permissions: permissions,
  };
  if (permissions.can_read_internal) {
    let evidence;
    try {
      evidence = parse(ticket.routing_evidence) || {};
    } catch {
      evidence = {};
    }
    result.routing_explanation = {
      reason: evidence.reason || null,
      source: evidence.source || null,
      auto_assigned: evidence.policy === 'least_open_then_oldest_assignment',
      load_before: evidence.load_before ?? null,
      capacity: evidence.capacity ?? null,
    };
    if (ticket.assignee_id) {
      result.assignee_name ||= (await findUserFullNameById(ticket.assignee_id, database))?.full_name;
      result.assignee_open_count = loads
        ? loads.get(ticket.assignee_id) || 0
        : await countAgentOpenTickets(ticket.assignee_id, database);
    }
  }
  if (permissions.can_assign && ticket.owner_unit_id) {
    result.routing_assignable_agents = await listAssignableUnitAgents(
      ticket.owner_unit_id,
      ticket.reporter_id,
      database
    );
  }
  if (!permissions.can_read_internal) delete result.routing_evidence;
  return result;
}

export async function getRoutingUnitsForStaff(user, database = db) {
  if (!STAFF_ROLES.includes(user.role)) {
    throw routingError(403, 'STAFF_REQUIRED', 'Chức năng dành cho đội hỗ trợ.');
  }
  return routingEnabled() ? listActiveSupportUnits(database) : [];
}

export async function getRoutingSettingsSnapshot(user, database = db) {
  assertAdminRole(user);
  assertRoutingEnabled();
  const [settings, units, members, routes, agents, categories, loads] = await database.transaction(
    async trx => {
      const currentSettings = await findRoutingSettings(trx);
      if (!currentSettings) throw routingError(503, 'ROUTING_NOT_READY', 'Phân tuyến chưa được thiết lập.');
      return [
        currentSettings,
        ...(await Promise.all([
          listAllSupportUnits(trx),
          listUnitMemberships(trx),
          listCategoryUnitRoutes(trx),
          listActiveItAgents(['id', 'full_name', 'email'], 'id', trx),
          listActiveCategories(trx),
          countAllOpenAssignedTicketsByAssignee(trx),
        ])),
      ];
    },
    { isolationLevel: 'repeatable read' }
  );
  const byId = new Map(units.map(unit => [unit.id, unit.code]));
  return {
    ...settings,
    auto_assign: Boolean(settings.auto_assign),
    units: units.map(unit => ({
      ...unit,
      is_active: Boolean(unit.is_active),
      members: members
        .filter(member => member.unit_id === unit.id)
        .map(member => ({ user_id: member.user_id, is_available: Boolean(member.is_available) })),
    })),
    routes: routes.map(route => ({
      category_id: route.category_id,
      unit_code: byId.get(route.unit_id),
      keywords: parse(route.keywords),
    })),
    agents: agents.map(agent => ({
      ...agent,
      open_count: Number(loads.find(row => row.assignee_id === agent.id)?.count || 0),
    })),
    categories,
    defaults: routingDefaults,
  };
}

export async function saveRoutingSettingsConfiguration(user, body, database = db) {
  await routingTransaction(database, async trx => {
    const settings = await lockRouting(trx);
    validateRoutingSettingsVersion(settings, body.version);
    const current = await findActiveUserForShare(user.id, { role: 'ADMIN' }, trx);
    if (!current) throw routingError(403, 'ADMIN_REQUIRED', 'Quyền quản trị đã thay đổi.');
    const existing = await listAllSupportUnits(trx);
    if (existing.some(unit => !body.units.some(row => row.code === unit.code))) {
      throw routingError(400, 'UNIT_REQUIRED', 'Giữ nhóm cũ và tạm ngừng thay vì xóa khỏi cấu hình.');
    }
    for (const row of body.units) {
      const old = existing.find(unit => unit.code === row.code);
      if (old) {
        const active = await listActiveTicketsForUnit(old.id, trx);
        if (!row.is_active && active.length) {
          throw routingError(409, 'UNIT_HAS_ACTIVE_TICKETS', 'Chuyển ticket đang mở trước khi ngừng nhóm.');
        }
        if (
          active.some(
            ticket => ticket.assignee_id && !row.members.some(member => member.user_id === ticket.assignee_id)
          )
        ) {
          throw routingError(
            409,
            'MEMBER_HAS_ACTIVE_TICKETS',
            'Chuyển người phụ trách trước khi bỏ thành viên đang có ticket.'
          );
        }
      }
      for (const member of row.members) {
        if (!(await findActiveItAgentById(member.user_id, trx))) {
          throw routingError(400, 'INVALID_AGENT', 'Chỉ thêm kỹ thuật viên đang hoạt động.');
        }
      }
      await upsertSupportUnit(row, trx);
      const unit = await findSupportUnitByCode(row.code, trx);
      const ids = row.members.map(member => member.user_id);
      await deleteRemovedUnitMemberships(unit.id, ids, trx);
      for (const member of row.members) {
        await upsertUnitMembership(unit.id, member, trx);
      }
    }
    const units = await listAllSupportUnits(trx);
    // Small configuration table only. Application tickets/history are never removed.
    await clearCategoryUnitRoutes(trx);
    for (const row of body.routes) {
      if (!(await findActiveCategoryById(row.category_id, trx))) {
        throw routingError(400, 'INVALID_CATEGORY', 'Danh mục không hoạt động.');
      }
      const unit = units.find(item => item.code === row.unit_code);
      await insertCategoryUnitRoute(
        {
          category_id: row.category_id,
          unit_id: unit.id,
          keywords: JSON.stringify([...new Set(row.keywords.map(word => word.trim()))]),
        },
        trx
      );
    }
    await updateRoutingSettings(
      {
        version: settings.version + 1,
        auto_assign: body.auto_assign,
        max_open_per_agent: body.max_open_per_agent,
      },
      trx
    );
    await insertAuditLog(
      {
        actor_id: user.id,
        action: 'ROUTING_SETTINGS_UPDATED',
        entity_type: 'routing',
        entity_id: '1',
        safe_metadata: {
          version: settings.version + 1,
          units: body.units.map(row => ({
            code: row.code,
            is_active: row.is_active,
            members: row.members,
          })),
          routes: body.routes,
          max_open_per_agent: body.max_open_per_agent,
          auto_assign: body.auto_assign,
        },
      },
      trx
    );
  });
  return { saved: true };
}

export async function getAgentRoutingStatus(user, database = db) {
  if (user.role !== 'IT_AGENT') {
    throw routingError(403, 'AGENT_REQUIRED', 'Chức năng dành cho kỹ thuật viên.');
  }
  if (!routingEnabled()) return { enabled: false, units: [] };
  const [settings, units] = await database.transaction(
    async trx => {
      const currentSettings = await findRoutingSettings(trx);
      if (!currentSettings) throw routingError(503, 'ROUTING_NOT_READY', 'Phân tuyến chưa được thiết lập.');
      return [currentSettings, await listAgentActiveUnitMemberships(user.id, trx)];
    },
    { isolationLevel: 'repeatable read' }
  );
  const openCount = await countAgentOpenTickets(user.id, database);
  return {
    enabled: true,
    version: settings.version,
    open_count: openCount,
    capacity: settings.max_open_per_agent,
    units: units.map(unit => ({ ...unit, is_available: Boolean(unit.is_available) })),
  };
}

export async function updateAgentAvailability(user, body, database = db) {
  await routingTransaction(database, async trx => {
    const settings = await lockRouting(trx);
    validateRoutingSettingsVersion(settings, body.version);
    if (!(await findActiveUserForShare(user.id, { role: 'IT_AGENT' }, trx))) {
      throw routingError(403, 'AGENT_REQUIRED', 'Vai trò đã thay đổi.');
    }
    const updated = await updateUnitMemberAvailability(body.unit_id, user.id, body.is_available, trx);
    if (!updated) throw routingError(403, 'NOT_UNIT_MEMBER', 'Bạn không thuộc nhóm này.');
    await updateRoutingSettings({ version: settings.version + 1 }, trx);
    await insertAuditLog(
      {
        actor_id: user.id,
        action: 'ROUTING_AVAILABILITY_UPDATED',
        entity_type: 'support_unit',
        entity_id: String(body.unit_id),
        safe_metadata: { is_available: body.is_available, version: settings.version + 1 },
      },
      trx
    );
  });
  return { saved: true };
}

export async function manualRouteTicket(user, { ticketId, unit_id, version, reason, assignee_id }, database = db) {
  const ticket = await routingTransaction(database, async trx => {
    const settings = await lockRouting(trx);
    if (!(await findActiveUserForShare(user.id, { role: 'ADMIN' }, trx))) {
      throw routingError(403, 'ADMIN_REQUIRED', 'Quyền quản trị đã thay đổi.');
    }
    const before = await findTicketByIdForUpdate(ticketId, trx);
    if (!before) throw routingError(404, 'TICKET_NOT_FOUND', 'Không tìm thấy ticket.');
    if (before.version !== version) {
      throw routingError(409, 'STALE_VERSION', 'Ticket đã thay đổi; tải lại trước khi lưu.');
    }
    if (['RESOLVED', 'CLOSED'].includes(before.status)) {
      throw routingError(409, 'TICKET_RESOLVED', 'Ticket đã giải quyết hoặc đã đóng; không tự thay đổi tuyến cũ.');
    }
    // A manual change stays explicit; never silently reclassify priority or SLA.
    const unit = await findActiveSupportUnitById(unit_id, trx);
    if (!unit) throw routingError(400, 'INVALID_UNIT', 'Nhóm không hoạt động.');
    const allocation =
      assignee_id === null
        ? { assignee_id: null, load_before: null }
        : await allocateAgent(trx, unit.id, before.reporter_id, settings, assignee_id, before.id);
    const changes = {
      owner_unit_id: unit.id,
      assignee_id: allocation.assignee_id,
      routing_status: allocation.assignee_id ? 'ASSIGNED' : 'TEAM_QUEUE',
      version: before.version + 1,
      updated_at: new Date(),
      routing_evidence: JSON.stringify({
        version: 1,
        source: 'MANUAL',
        configuration_version: settings.version,
        unit_id: unit.id,
        ...allocation,
      }),
    };
    await updateTicketById(before.id, changes, trx);
    await insertTicketHistory(
      {
        ticket_id: before.id,
        actor_id: user.id,
        event_type: 'ROUTED',
        old_value: before.owner_unit_id && String(before.owner_unit_id),
        new_value: String(unit.id),
        note: reason,
      },
      trx
    );
    await insertAuditLog(
      {
        actor_id: user.id,
        action: 'TICKET_ROUTED',
        entity_type: 'ticket',
        entity_id: String(before.id),
        safe_metadata: {
          version: changes.version,
          old_unit: before.owner_unit_id,
          unit_id: unit.id,
          old_assignee: before.assignee_id,
          assignee_id: changes.assignee_id,
          reason,
        },
      },
      trx
    );
    const updated = { ...before, ...changes };
    const recipients = await routingRecipients(trx, updated);
    await createNotifications(
      trx,
      recipients.map(id => ({
        recipient_id: id,
        ticket_id: before.id,
        notification_type: 'ASSIGNED',
        title: 'Ticket được chuyển tuyến',
        message: `Ticket ${before.ticket_code}`,
        deduplication_key: `route:${before.id}:${changes.version}:${id}`,
      }))
    );
    return findTicketById(before.id, trx);
  });
  return presentRouting(database, user, ticket);
}
