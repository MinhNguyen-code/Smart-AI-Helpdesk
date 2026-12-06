import { db } from '../db/index.js';
import {findActiveUserForShare} from '../repositories/userRepository.js';
import {assertServiceApproval} from '../policies/serviceApprovalPolicy.js';
import { fail } from '../errors/AppError.js';
import { routingError } from '../policies/routingPolicy.js';
import {
  assertSubtaskStatusTransition,
  canCreateSubtask,
  canUpdateSubtask,
  presentSubtaskForReporter,
  proposeTicketSubtasks,
  summarizeSubtasks,
} from '../policies/subtaskPolicy.js';
import { insertAuditLog } from '../repositories/auditRepository.js';
import { insertTicketHistory } from '../repositories/historyRepository.js';
import {
  findActiveSupportUnitById,
  findUnitMembership,
  listAllSupportUnits,
  listCategoryUnitRoutesWithStatus,
  pluckUnitRecipientAgentIds,
} from '../repositories/routingRepository.js';
import {
  findTicketSubtaskById,
  findTicketSubtaskByIdForUpdate,
  insertTicketSubtask,
  listTicketSubtasks,
  updateTicketSubtaskById,
} from '../repositories/subtaskRepository.js';
import {
  findAuthorizedTicketById,
  findTicketByIdForUpdate,
} from '../repositories/ticketRepository.js';
import { createNotifications } from './notificationService.js';
import {
  allocateAgent,
  assertRoutingEnabled,
  lockRouting,
  routingTransaction,
} from './routingService.js';

export async function getTicketSubtasksForUser(user, ticketId, database = db) {
  const ticket = await findAuthorizedTicketById(ticketId, user, database);
  if (!ticket) fail(404, 'Ticket not found');
  const rows = await listTicketSubtasks(ticket.id, database);
  const summary = summarizeSubtasks(rows);
  const items = user.role === 'END_USER' ? rows.map(presentSubtaskForReporter) : rows;
  return { summary, items };
}

export async function createTicketSubtaskForUser(
  user,
  ticketId,
  { unit_id, title, description, assignee_id },
  database = db
) {
  assertRoutingEnabled();
  return routingTransaction(database, async trx => {
    const settings = await lockRouting(trx);
    const parent = await findTicketByIdForUpdate(ticketId, trx);
    if (!parent) fail(404, 'Ticket not found');
    const currentActor=await findActiveUserForShare(user.id,{},trx);if(!currentActor)fail(401,'Account inactive');user=currentActor;
    assertServiceApproval(parent,'handle');
    const ownerMember =
      user.role === 'IT_AGENT' && parent.owner_unit_id
        ? await findUnitMembership(parent.owner_unit_id, user.id, true, trx)
        : null;
    if (!canCreateSubtask(user, parent, Boolean(ownerMember))) {
      throw routingError(
        403,
        'SUBTASK_ACTION_FORBIDDEN',
        'Chỉ người phụ trách chính hoặc quản trị viên được tạo nhiệm vụ phối hợp.'
      );
    }
    const unit = await findActiveSupportUnitById(unit_id, trx);
    if (!unit) throw routingError(400, 'INVALID_UNIT', 'Nhóm phối hợp không hoạt động.');

    const allocation =
      assignee_id === null
        ? { assignee_id: null }
        : await allocateAgent(trx, unit.id, parent.reporter_id, settings, assignee_id);

    const taskId = await insertTicketSubtask(
      {
        ticket_id: parent.id,
        unit_id: unit.id,
        assignee_id: allocation.assignee_id,
        created_by: user.id,
        title,
        description,
        status: 'OPEN',
        version: 1,
      },
      trx
    );

    await insertTicketHistory(
      {
        ticket_id: parent.id,
        actor_id: user.id,
        event_type: 'SUBTASK_CREATED',
        new_value: String(taskId),
        note: `${unit.code}: ${title}`,
      },
      trx
    );

    await insertAuditLog(
      {
        actor_id: user.id,
        action: 'SUBTASK_CREATED',
        entity_type: 'ticket_task',
        entity_id: String(taskId),
        safe_metadata: {
          ticket_id: parent.id,
          unit_id: unit.id,
          assignee_id: allocation.assignee_id,
        },
      },
      trx
    );

    const recipientIds = allocation.assignee_id
      ? [allocation.assignee_id]
      : await pluckUnitRecipientAgentIds(unit.id, null, trx);
    const filteredRecipients = [...new Set(recipientIds)].filter(
      id => id !== user.id && id !== parent.reporter_id
    );
    if (filteredRecipients.length) {
      await createNotifications(
        trx,
        filteredRecipients.map(recipientId => ({
          recipient_id: recipientId,
          ticket_id: parent.id,
          notification_type: 'ASSIGNED',
          title: 'Nhiệm vụ phối hợp mới',
          message: `Ticket ${parent.ticket_code}: ${title}`,
          deduplication_key: `subtask:create:${taskId}:${recipientId}`,
        }))
      );
    }

    return findTicketSubtaskById(taskId, parent.id, trx);
  });
}

export async function updateTicketSubtaskForUser(
  user,
  ticketId,
  { taskId, version, status, assignee_id },
  database = db
) {
  assertRoutingEnabled();
  return routingTransaction(database, async trx => {
    const settings = assignee_id !== undefined ? await lockRouting(trx) : null;
    const parent = await findTicketByIdForUpdate(ticketId, trx);
    if (!parent) fail(404, 'Ticket not found');
    const currentActor=await findActiveUserForShare(user.id,{},trx);if(!currentActor)fail(401,'Account inactive');user=currentActor;
    assertServiceApproval(parent,'handle');
    const subtask = await findTicketSubtaskByIdForUpdate(taskId, parent.id, trx);
    if (!subtask) fail(404, 'Subtask not found');
    if (subtask.version !== version) {
      throw routingError(409, 'STALE_VERSION', 'Nhiệm vụ đã thay đổi; tải lại trước khi lưu.');
    }

    const unitMember =
      user.role === 'IT_AGENT'
        ? await findUnitMembership(subtask.unit_id, user.id, true, trx)
        : null;
    if (!canUpdateSubtask(user, subtask, parent, Boolean(unitMember))) {
      throw routingError(
        403,
        'SUBTASK_ACTION_FORBIDDEN',
        'Chỉ thành viên được giao trong nhóm phối hợp hoặc quản trị viên được cập nhật nhiệm vụ này.'
      );
    }

    const now = new Date();
    const changes = { version: subtask.version + 1, updated_at: now };

    if (assignee_id !== undefined) {
      if (user.role === 'IT_AGENT' && assignee_id !== user.id) {
        throw routingError(403, 'SUBTASK_ACTION_FORBIDDEN', 'Kỹ thuật viên chỉ được tự nhận nhiệm vụ cho mình.');
      }
      const allocation =
        assignee_id === null
          ? { assignee_id: null }
          : await allocateAgent(trx, subtask.unit_id, parent.reporter_id, settings, assignee_id);
      changes.assignee_id = allocation.assignee_id;
    }

    if (status !== undefined) {
      assertSubtaskStatusTransition(subtask.status, status);
      changes.status = status;
      if (status === 'RESOLVED') {
        changes.resolved_at = now;
      }
    }

    await updateTicketSubtaskById(subtask.id, changes, trx);

    await insertTicketHistory(
      {
        ticket_id: parent.id,
        actor_id: user.id,
        event_type: 'SUBTASK_UPDATED',
        old_value: subtask.status,
        new_value: changes.status || subtask.status,
        note: `task:${subtask.id}`,
      },
      trx
    );

    await insertAuditLog(
      {
        actor_id: user.id,
        action: 'SUBTASK_UPDATED',
        entity_type: 'ticket_task',
        entity_id: String(subtask.id),
        safe_metadata: {
          ticket_id: parent.id,
          old_status: subtask.status,
          new_status: changes.status || subtask.status,
          assignee_id: changes.assignee_id ?? subtask.assignee_id,
          version: changes.version,
        },
      },
      trx
    );

    if (changes.status === 'RESOLVED' && parent.assignee_id && parent.assignee_id !== user.id) {
      await createNotifications(trx, [
        {
          recipient_id: parent.assignee_id,
          ticket_id: parent.id,
          notification_type: 'TICKET_REPLY',
          title: 'Nhiệm vụ phối hợp đã hoàn tất',
          message: `Ticket ${parent.ticket_code}: ${subtask.title}`,
          deduplication_key: `subtask:resolved:${subtask.id}:${changes.version}:${parent.assignee_id}`,
        },
      ]);
    }

    return findTicketSubtaskById(subtask.id, parent.id, trx);
  });
}

export async function autoDecomposeTicketSubtasks(user, ticketId, database = db) {
  assertRoutingEnabled();
  return routingTransaction(database, async trx => {
    const settings = await lockRouting(trx);
    const parent = await findTicketByIdForUpdate(ticketId, trx);
    if (!parent) fail(404, 'Ticket not found');
    const currentActor=await findActiveUserForShare(user.id,{},trx);if(!currentActor)fail(401,'Account inactive');user=currentActor;
    assertServiceApproval(parent,'handle');
    const ownerMember =
      user.role === 'IT_AGENT' && parent.owner_unit_id
        ? await findUnitMembership(parent.owner_unit_id, user.id, true, trx)
        : null;
    if (!canCreateSubtask(user, parent, Boolean(ownerMember))) {
      throw routingError(
        403,
        'SUBTASK_ACTION_FORBIDDEN',
        'Chỉ người phụ trách chính hoặc quản trị viên được tạo nhiệm vụ phối hợp.'
      );
    }

    const [routeRows, units, existingTasks] = await Promise.all([
      listCategoryUnitRoutesWithStatus(trx),
      listAllSupportUnits(trx),
      listTicketSubtasks(parent.id, trx),
    ]);
    const unitById = new Map(units.map(u => [u.id, u]));
    const routes = routeRows.map(row => {
      const unit = unitById.get(row.unit_id);
      return {
        ...row,
        unit_code: row.unit_code || unit?.code || null,
        unit_name: row.unit_name || unit?.name || null,
        keywords: typeof row.keywords === 'string' ? JSON.parse(row.keywords) : row.keywords,
      };
    });

    const proposedList = proposeTicketSubtasks(
      { title: parent.title, description: parent.description },
      routes
    );
    const activeUnitIds = new Set(
      existingTasks.filter(task => task.status !== 'RESOLVED').map(task => task.unit_id)
    );
    const remainingProposals = proposedList.filter(p => !activeUnitIds.has(p.unit_id));

    let createdCount = 0;
    for (const proposed of remainingProposals) {
      const unit = await findActiveSupportUnitById(proposed.unit_id, trx);
      if (!unit) continue;

      const allocation = await allocateAgent(trx, unit.id, parent.reporter_id, settings);
      const taskId = await insertTicketSubtask(
        {
          ticket_id: parent.id,
          unit_id: unit.id,
          assignee_id: allocation.assignee_id,
          created_by: user.id,
          title: proposed.title,
          description: proposed.description,
          status: 'OPEN',
          version: 1,
        },
        trx
      );
      createdCount += 1;

      await insertTicketHistory(
        {
          ticket_id: parent.id,
          actor_id: user.id,
          event_type: 'SUBTASK_CREATED',
          new_value: String(taskId),
          note: `${unit.code}: ${proposed.title}`,
        },
        trx
      );

      await insertAuditLog(
        {
          actor_id: user.id,
          action: 'SUBTASK_CREATED',
          entity_type: 'ticket_task',
          entity_id: String(taskId),
          safe_metadata: {
            ticket_id: parent.id,
            unit_id: unit.id,
            assignee_id: allocation.assignee_id,
            auto_decomposed: true,
          },
        },
        trx
      );

      const recipientIds = allocation.assignee_id
        ? [allocation.assignee_id]
        : await pluckUnitRecipientAgentIds(unit.id, null, trx);
      const filteredRecipients = [...new Set(recipientIds)].filter(
        id => id !== user.id && id !== parent.reporter_id
      );
      if (filteredRecipients.length) {
        await createNotifications(
          trx,
          filteredRecipients.map(recipientId => ({
            recipient_id: recipientId,
            ticket_id: parent.id,
            notification_type: 'ASSIGNED',
            title: 'Nhiệm vụ phối hợp mới (Tự động phân rã)',
            message: `Ticket ${parent.ticket_code}: ${proposed.title}`,
            deduplication_key: `subtask:create:${taskId}:${recipientId}`,
          }))
        );
      }
    }

    const items = await listTicketSubtasks(parent.id, trx);
    return {
      created_count: createdCount,
      items,
      summary: summarizeSubtasks(items),
    };
  });
}
