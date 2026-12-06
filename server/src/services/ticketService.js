import { randomUUID } from 'node:crypto';
import { STAFF_ROLES, TICKET_PAGE_SIZE } from '../constants/domainConstants.js';
import { db } from '../db/index.js';
import { fail } from '../errors/AppError.js';
import { hasRouting, routingEnabled, routingError } from '../policies/routingPolicy.js';
import { detectOutageHotspots } from '../policies/outageDetectorPolicy.js';
import { assertParentCanResolveWithSubtasks } from '../policies/subtaskPolicy.js';
import {
  assertStatusTransition,
  calculateDeadlines,
  calculateSlaPauseExtension,
  classifyPriority,
  fiveStateWorkflowEnabled,
} from '../policies/ticketPolicy.js';
import { getRecentTicketsForHotspotDetection } from '../repositories/analyticsRepository.js';
import { listTicketAttachments } from '../repositories/attachmentRepository.js';
import { insertAuditLog } from '../repositories/auditRepository.js';
import {
  findActiveCategoryById,
  listActiveCategories,
} from '../repositories/categoryRepository.js';
import {
  findTicketCommentById,
  insertTicketComment,
  listTicketComments,
} from '../repositories/commentRepository.js';
import {
  insertTicketHistory,
  listTicketHistory,
} from '../repositories/historyRepository.js';
import { listActivePriorityRules } from '../repositories/ruleRepository.js';
import { findActiveSlaPolicyByPriority } from '../repositories/slaRepository.js';
import { listTicketSubtasks } from '../repositories/subtaskRepository.js';
import {
  buildAuthorizedTicketQuery,
  countOpenTicketsByAssigneeIds,
  filterTicketList,
  findAuthorizedTicketById,
  findAuthorizedTicketByIdForUpdate,
  findSimilarAuthorizedTickets,
  findTicketByCodeAndReporter,
  findTicketById,
  findTicketByIdForUpdate,
  insertTicket,
  markTicketFirstResponseIfNull,
  scopeTicketList,
  sortTicketList,
  updateTicketById,
} from '../repositories/ticketRepository.js';
import {
  findActiveItAgentById,
  findActiveUserForShare,
  findUserFullNameById,
  findUserNamesByIds,
  listActiveItAgents,
  listActiveStaffUsers,
} from '../repositories/userRepository.js';
import { deriveTicketCode } from '../validators/ticketValidator.js';
import { createNotifications } from './notificationService.js';
import { allowedActions } from '../policies/ticketWorkflowPolicy.js';
import { publicTicketFields } from './ticketWorkflowRead.js';
import {applyWorkLifecycle} from './ticketWorkService.js';

function presentCurrentTicket(user, ticket) {
  const actions = allowedActions({ ...user, is_active: true }, ticket, { fiveStates: fiveStateWorkflowEnabled() })
    .filter(action => action !== 'unassign')
    .filter(action => !ticket.routing_permissions || (['assign','claim'].includes(action) ? ticket.routing_permissions.can_assign
      : ['start','resume','resolve','request_information','acknowledge','reply_internal'].includes(action) ? ticket.routing_permissions.can_handle : true));
  return { ...(user.role === 'END_USER' ? publicTicketFields(ticket) : ticket), work_plan_required:Boolean(ticket.work_plan_required), workflow_five_states: fiveStateWorkflowEnabled(), allowed_actions: actions, oversight_actions: [] };
}
import {
  allocateAgent,
  initialRouting,
  initialServiceRouting,
  lockRouting,
  presentRouting,
  routingPresentationContext,
  requireTicketAction,
  routingRecipients,
  routingTransaction,
  ticketRoutingPermissions,
} from './routingService.js';

export function getActiveCategories(database = db) {
  return listActiveCategories(database);
}

export function getActiveAgentsForStaff(user, database = db) {
  if (!STAFF_ROLES.includes(user.role)) fail(403, 'Staff role required');
  return listActiveItAgents(['id', 'full_name'], 'full_name', database);
}

export async function findSimilarTicketsForUser(user, rawQuery, database = db) {
  const cleaned = String(rawQuery || '')
    .replace(/[%_]/g, ' ')
    .trim();
  if (cleaned.length < 4) {
    return { tickets: [], hotspots: [] };
  }
  const keywords = [...new Set(cleaned.split(/\s+/).filter(word => word.length >= 3))].slice(0, 4);
  if (keywords.length === 0) {
    return { tickets: [], hotspots: [] };
  }
  const [tickets, recentTickets] = await Promise.all([
    findSimilarAuthorizedTickets(user, keywords, 3, database),
    user.role === 'END_USER' ? Promise.resolve([]) : getRecentTicketsForHotspotDetection(new Date(Date.now() - 60 * 60000), database)
      .whereIn('tickets.id', buildAuthorizedTicketQuery(database, user).select('tickets.id')),
  ]);
  const hotspotReport = detectOutageHotspots(recentTickets, { windowMinutes: 60, minTicketCount: 3 });
  return {
    tickets,
    hotspots: hotspotReport.hotspots.slice(0, 2),
  };
}

export async function listTicketsForUser(user, options, filters = {}, database = db) {
  const { page } = options;
  const isRoutingEnabled = routingEnabled();
  const scoped = scope =>
    scopeTicketList(database, buildAuthorizedTicketQuery(database, user), user, scope, isRoutingEnabled);
  const query = filterTicketList(scoped(options.scope), options);
  if (filters.status) {
    query.where('status', filters.status);
  }
  if (filters.routing_status) {
    query.where('routing_status', filters.routing_status);
  }
  const [{ count }] = await query.clone().count('* as count');
  const statusRows = await query.clone().select('status').count('* as count').groupBy('status');
  const items = await sortTicketList(query, options.sort)
    .limit(TICKET_PAGE_SIZE)
    .offset((page - 1) * TICKET_PAGE_SIZE);
  const assigneeIds = [...new Set(items.map(item => item.assignee_id).filter(Boolean))];
  const reporters = await findUserNamesByIds(
    [...new Set([...items.map(item => item.reporter_id), ...assigneeIds])],
    database
  );
  const names = new Map(reporters.map(u => [u.id, u.full_name]));
  const staff = STAFF_ROLES.includes(user.role);
  const workloads =
    staff && assigneeIds.length ? await countOpenTicketsByAssigneeIds(assigneeIds, null, database) : [];
  const loads = new Map(workloads.map(row => [row.assignee_id, Number(row.count)]));
  const readContext=await routingPresentationContext(database,user,items);
  const queueCounts = {};
  if (staff) {
    for (const scope of ['all', 'mine', ...(isRoutingEnabled ? ['team', 'review'] : [])]) {
      const row = await scoped(scope).count('* as count').first();
      queueCounts[scope] = Number(row.count);
    }
  }
  return {
    items: await Promise.all(
      items.map(item =>
        presentRouting(
          database,
          user,
          {
            ...item,
            reporter_name: names.get(item.reporter_id),
            assignee_name: names.get(item.assignee_id) || null,
          },
          loads,
          readContext
        ).then(ticket => presentCurrentTicket(user, ticket))
      )
    ),
    total: Number(count),
    statusCounts: Object.fromEntries(statusRows.map(row => [row.status, Number(row.count)])),
    page,
    pageSize: TICKET_PAGE_SIZE,
    routing: isRoutingEnabled,
    workflow: fiveStateWorkflowEnabled(),
    ...(staff ? { queueCounts } : {}),
  };
}

export async function createTicketForUser(
  user,
  { title, description, impact, category_id: categoryId, request_id: requestId, diagnostic_session_id:diagnosticSessionId },
  database = db,
  catalogRequest = null
) {
  const ticketCode = deriveTicketCode(user.id, requestId);

  async function executeCreate(replayOnly = false) {
    return routingTransaction(database, async trx => {
      // Allocation locks candidate users. Serialize routing before taking any
      // reporter user lock, including when two team agents submit at once.
      const createRoutingSettings=routingEnabled()?await lockRouting(trx):null;
      const currentActor=await findActiveUserForShare(user.id, {}, trx);
      if (!currentActor) fail(401, 'Account inactive');
      user=currentActor;
      async function replay(previous) {
        if(catalogRequest){if(previous.ticket_kind!=='SERVICE_REQUEST'||previous.catalog_service_id!==catalogRequest.id||previous.service_request_hash!==catalogRequest.hash)fail(409,'Mã gửi đã dùng cho yêu cầu khác.','REQUEST_ID_REUSED');return Object.defineProperty(await presentRouting(trx,user,previous),'_replayed',{value:true,enumerable:false});}
        if(previous.ticket_kind==='SERVICE_REQUEST')fail(409,'Mã gửi đã dùng cho yêu cầu dịch vụ.','REQUEST_ID_REUSED');
        if(diagnosticSessionId&&!await trx('diagnostic_sessions').where({id:diagnosticSessionId,user_id:user.id,ticket_id:previous.id}).first())fail(409,'Ticket request ID already linked to different diagnostic evidence','REQUEST_ID_REUSED');
        const sameFields = previous.title === title && previous.description === description && previous.impact === impact && (categoryId === null || previous.category_id === categoryId);
        if(!sameFields)fail(409,'Ticket request ID was already used for different fields','REQUEST_ID_REUSED');
        return Object.defineProperty(await presentRouting(trx,user,previous),'_replayed',{value:true,enumerable:false});
      }
      if (requestId) {
        const previous = await findTicketByCodeAndReporter(ticketCode, user.id, trx);
        if (previous) {
          return replay(previous);
        }
      }
      if (replayOnly) return null;
      const service=catalogRequest&&await catalogRequest.prepare(trx);
      if(service){title=service.title;description=service.description;categoryId=service.category_id;}
      let diagnostic;
      if(diagnosticSessionId){
        diagnostic=await trx('diagnostic_sessions').where({id:diagnosticSessionId,user_id:user.id}).forUpdate().first();
        if(!diagnostic)fail(404,'Diagnostic session not found');
        if(diagnostic.ticket_id){
          // A concurrent identical request may have committed while this lock waited.
          // A locking read sees that commit even under MySQL REPEATABLE READ.
          const linked=requestId&&await trx('tickets').where({id:diagnostic.ticket_id,ticket_code:ticketCode,reporter_id:user.id}).forShare().first();
          if(linked)return replay(linked);
          fail(409,'Diagnostic session already linked to a ticket','DIAGNOSTIC_ALREADY_LINKED');
        }
      }
      if (categoryId !== null && !(await findActiveCategoryById(categoryId, trx))) {
        fail(400, 'Invalid category');
      }
      const rules = await listActivePriorityRules(trx);
      const decision = service?.sla_priority?{priority:service.sla_priority,reason:'SLA được Admin cấu hình cho dịch vụ',evidence:{source:'catalog_service',service_id:service.id,version:service.version}}:classifyPriority({ title, description, impact }, rules);
      const policy = await findActiveSlaPolicyByPriority(decision.priority, trx);
      if (!policy) fail(503, 'SLA policy unavailable');
      const deadlines = service?.approval_required?{response_deadline_at:null,resolution_deadline_at:null}:calculateDeadlines(new Date(), policy);
      const routing = service?await initialServiceRouting(trx,service,user.id,createRoutingSettings):await initialRouting(trx, { title, description, impact, category_id: categoryId }, user.id,createRoutingSettings);
      const id = await insertTicket(
        {
          title,
          description,
          impact,
          category_id: categoryId,
          reporter_id: user.id,
          work_plan_required: true,
          ticket_code: ticketCode,
          priority: decision.priority,
          priority_reason: decision.reason,
          priority_evidence: JSON.stringify(decision.evidence),
          ...deadlines,
          ...routing,
          ...(service?{ticket_kind:'SERVICE_REQUEST',catalog_service_id:service.id,service_request_hash:catalogRequest.hash,service_snapshot:JSON.stringify({...service.snapshot,sla:{priority:decision.priority,response_minutes:Number(policy.response_minutes),resolution_minutes:Number(policy.resolution_minutes)},sla_starts:service.approval_required?'APPROVAL':'CREATION'}),service_answers:JSON.stringify(service.answers),approval_status:service.approval_required?'PENDING':'NOT_REQUIRED'}:{}),
        },
        trx
      );
      await insertTicketHistory(
        { ticket_id: id, actor_id: user.id, event_type: 'CREATED', new_value: 'OPEN' },
        trx
      );
      if(diagnostic)await trx('diagnostic_sessions').where({id:diagnostic.id}).update({ticket_id:id});
      const created = await findTicketById(id, trx);
      if (hasRouting(created)) {
        await insertTicketHistory(
          {
            ticket_id: id,
            actor_id: user.id,
            event_type: 'ROUTED',
            new_value: created.owner_unit_id && String(created.owner_unit_id),
            note: created.routing_status,
          },
          trx
        );
      }
      const recipients = hasRouting(created)
        ? (await routingRecipients(trx, created)).map(recipientId => ({ id: recipientId }))
        : await listActiveStaffUsers(trx);
      if (recipients.length) {
        await createNotifications(
          trx,
          recipients.map(recipient => ({
            recipient_id: recipient.id,
            ticket_id: id,
            notification_type: 'TICKET_CREATED',
            title: 'Yêu cầu hỗ trợ mới',
            message: hasRouting(created) ? `Ticket ${created.ticket_code}` : title,
            deduplication_key: `created:${id}:${recipient.id}`,
          }))
        );
      }
      await insertAuditLog(
        {
          actor_id: user.id,
          action: 'TICKET_CREATED',
          entity_type: 'ticket',
          entity_id: String(id),
          safe_metadata: hasRouting(created)
            ? {
                owner_unit_id: created.owner_unit_id,
                assignee_id: created.assignee_id,
                routing_status: created.routing_status,
              }
            : null,
        },
        trx
      );
      return presentRouting(trx, user, created);
    });
  }

  try {
    return await executeCreate(false);
  } catch (error) {
    if (requestId && error?.code === 'ER_DUP_ENTRY') {
      const replayed = await executeCreate(true);
      if (replayed) return replayed;
    }
    throw error;
  }
}

export async function getTicketDetailForUser(user, ticketId, database = db) {
  const ticket = await findAuthorizedTicketById(ticketId, user, database);
  if (!ticket) fail(404, 'Ticket not found');
  const permissions = await ticketRoutingPermissions(database, user, ticket);
  const publicOnly = user.role === 'END_USER' || (permissions ? !permissions.can_read_internal : user.role !== 'ADMIN' && ticket.assignee_id !== user.id);
  const reporter = await findUserFullNameById(ticket.reporter_id, database);
  const assignee = ticket.assignee_id && (await findUserFullNameById(ticket.assignee_id, database));
  return {
    diagnostic:await database('diagnostic_sessions').where({ticket_id:ticket.id}).select('id','category','outcome','report','created_at').first()||null,
    ...presentCurrentTicket(user, await presentRouting(database, user, ticket)),
    reporter_name: reporter?.full_name,
    assignee_name: assignee?.full_name,
    comments: await listTicketComments(ticket.id, publicOnly, database),
    history: await listTicketHistory(ticket.id, publicOnly, database),
    attachments: await listTicketAttachments(ticket.id, database),
  };
}

export async function getTicketCommentsForUser(user, ticketId, database = db) {
  const ticket = await findAuthorizedTicketById(ticketId, user, database);
  if (!ticket) fail(404, 'Ticket not found');
  const permissions = await ticketRoutingPermissions(database, user, ticket);
  const publicOnly = user.role === 'END_USER' || (permissions ? !permissions.can_read_internal : user.role !== 'ADMIN' && ticket.assignee_id !== user.id);
  return listTicketComments(ticket.id, publicOnly, database);
}

export async function addTicketCommentForUser(user, ticketId, { message, visibility }, database = db) {
  if (visibility === 'internal' && user.role === 'END_USER') fail(403, 'Staff role required');
  return database.transaction(async trx => {
    const ticket = await findAuthorizedTicketByIdForUpdate(ticketId, user, trx);
    if (!ticket) fail(404, 'Ticket not found');
    if (ticket.status === 'CLOSED') {
      fail(409, 'Closed tickets cannot be changed', 'INVALID_TICKET_STATE');
    }
    await requireTicketAction(trx, user, ticket, 'reply', visibility);
    const id = await insertTicketComment(
      {
        ticket_id: ticket.id,
        author_id: user.id,
        message,
        visibility,
      },
      trx
    );
    await insertTicketHistory(
      {
        ticket_id: ticket.id,
        actor_id: user.id,
        event_type: 'COMMENT_ADDED',
        new_value: String(id),
      },
      trx
    );
    // In 5-state workflow, a reporter public reply on a PENDING_USER ticket atomically resumes work and compensates SLA pause time.
    if (visibility === 'public' && ticket.reporter_id === user.id && ticket.status === 'PENDING_USER') {
      const now = new Date();
      const pauseCompensation = calculateSlaPauseExtension(ticket, now);
      await updateTicketById(
        ticket.id,
        {
          status: 'IN_PROGRESS',
          version: ticket.version + 1,
          updated_at: now,
          pending_user_started_at: pauseCompensation.pending_user_started_at,
          sla_paused_seconds: pauseCompensation.sla_paused_seconds,
          ...(pauseCompensation.resolution_deadline_at
            ? { resolution_deadline_at: pauseCompensation.resolution_deadline_at }
            : {}),
        },
        trx
      );
      await insertTicketHistory(
        {
          ticket_id: ticket.id,
          actor_id: user.id,
          event_type: 'WORK_RESUMED',
          old_value: 'PENDING_USER',
          new_value: 'IN_PROGRESS',
          ...(pauseCompensation.extended_seconds > 0
            ? { note: `sla_extended_seconds:${pauseCompensation.extended_seconds}` }
            : {}),
        },
        trx
      );
    }
    if (
      user.role !== 'END_USER' &&
      (!hasRouting(ticket) || ticket.reporter_id !== reqUserId(user)) &&
      !ticket.first_response_at &&
      visibility === 'public'
    ) {
      await markTicketFirstResponseIfNull(ticket.id, new Date(), trx);
    }
    const recipients =
      visibility === 'internal'
        ? [ticket.assignee_id].filter(recipientId => recipientId && recipientId !== user.id)
        : [ticket.reporter_id, ticket.assignee_id].filter(recipientId => recipientId && recipientId !== user.id);
    if (recipients.length) {
      await createNotifications(
        trx,
        [...new Set(recipients)].map(recipientId => ({
          recipient_id: recipientId,
          ticket_id: ticket.id,
          notification_type: 'TICKET_REPLY',
          title: 'Phản hồi mới',
          message: `Ticket ${ticket.ticket_code} có phản hồi mới`,
          deduplication_key: `reply:${ticket.id}:${recipientId}:${randomUUID()}`,
        }))
      );
    }
    return findTicketCommentById(id, trx);
  });
}

function reqUserId(user) {
  return user?.id;
}

export async function assignTicketForUser(user, ticketId, { assigneeId, version, reason }, database = db) {
  if (!STAFF_ROLES.includes(user.role)) fail(403, 'Staff role required');
  if (user.role === 'IT_AGENT' && assigneeId !== user.id) {
    fail(403, 'Agents may only accept their own assignment');
  }
  return routingTransaction(database, async trx => {
    // Allocation and manual routing lock configuration before the ticket. This
    // preliminary read never authorizes a write; the locked version is checked below.
    const observed = await findTicketById(ticketId, trx);
    const settings = routingEnabled() || hasRouting(observed || {}) ? await lockRouting(trx) : null;
    const assignee = await findActiveItAgentById(assigneeId, trx);
    if (!assignee) fail(400, 'Invalid assignee');
    const previous = await findTicketByIdForUpdate(ticketId, trx);
    if (!previous) fail(404, 'Ticket not found');
    if (previous.version !== version) fail(409, 'Ticket changed; refresh before retry');
    let routingAssignment;
    await requireTicketAction(trx, user, previous, 'assign');
    if (['RESOLVED','CLOSED'].includes(previous.status)) fail(409, 'Finished tickets cannot be reassigned', 'INVALID_TICKET_STATE');
    if (previous.assignee_id && previous.assignee_id !== assigneeId && (typeof reason !== 'string' || reason.trim().length < 3 || reason.length > 1000)) fail(400, 'Transfer reason required', 'REASON_REQUIRED');
    if (hasRouting(previous)) {
      if (!settings) throw routingError(409, 'STALE_VERSION', 'Tuyến đã thay đổi; tải lại ticket trước khi lưu.');
      await requireTicketAction(trx, user, previous, 'assign');
      if (!previous.owner_unit_id) {
        throw routingError(409, 'ROUTE_REQUIRED', 'Quản trị viên cần chọn nhóm phụ trách trước.');
      }
      if (previous.assignee_id === assigneeId) {
        throw routingError(409, 'ASSIGNMENT_UNCHANGED', 'Người phụ trách không thay đổi.');
      }
      if (
        previous.assignee_id &&
        (typeof reason !== 'string' || reason.trim().length < 3 || reason.length > 1000)
      ) {
        throw routingError(400, 'REASON_REQUIRED', 'Ghi lý do thay người phụ trách.');
      }
      const allocation = await allocateAgent(
        trx,
        previous.owner_unit_id,
        previous.reporter_id,
        settings,
        assigneeId,
        previous.id
      );
      routingAssignment = {
        source: 'ASSIGNMENT',
        configuration_version: settings.version,
        unit_id: previous.owner_unit_id,
        ...allocation,
        capacity: settings.max_open_per_agent,
      };
    }
    await updateTicketById(
      previous.id,
      {
        assignee_id: assigneeId,
        version: version + 1,
        updated_at: new Date(),
        ...(hasRouting(previous)
          ? { routing_status: 'ASSIGNED', routing_evidence: JSON.stringify(routingAssignment) }
          : {}),
      },
      trx
    );
    await insertTicketHistory(
      {
        ticket_id: previous.id,
        actor_id: user.id,
        event_type: 'ASSIGNED',
        old_value: previous.assignee_id && String(previous.assignee_id),
        new_value: String(assigneeId),
      },
      trx
    );
    await createNotifications(trx, [
      {
        recipient_id: assigneeId,
        ticket_id: previous.id,
        notification_type: 'ASSIGNED',
        title: 'Ticket được phân công',
        message: `Ticket ${previous.ticket_code}`,
        deduplication_key: `assign:${previous.id}:${version}`,
      },
      ...(previous.reporter_id !== assigneeId ? [{ recipient_id: previous.reporter_id, ticket_id: previous.id,
        notification_type: 'ASSIGNED', title: 'Đã có kỹ thuật viên phụ trách', message: `Ticket ${previous.ticket_code}`,
        deduplication_key: `assign-owner:${previous.id}:${version}` }] : []),
    ]);
    {
      await insertAuditLog(
        {
          actor_id: user.id,
          action: hasRouting(previous) ? 'ROUTING_ASSIGNEE_UPDATED' : 'TICKET_ASSIGNEE_UPDATED',
          entity_type: 'ticket',
          entity_id: String(previous.id),
          safe_metadata: {
            old_assignee: previous.assignee_id,
            assignee_id: assigneeId,
            reason: reason || null,
            version: version + 1,
          },
        },
        trx
      );
    }
    return presentRouting(trx, user, await findTicketById(previous.id, trx));
  });
}

export async function acknowledgeTicketForUser(user, ticketId, { version }, database = db) {
  if (!STAFF_ROLES.includes(user.role)) fail(403, 'Staff role required');
  return database.transaction(async trx => {
    const previous = await findTicketByIdForUpdate(ticketId, trx);
    if (!previous) fail(404, 'Ticket not found');
    const currentActor = await findActiveUserForShare(user.id, {}, trx);
    if (!currentActor) fail(401, 'Account inactive');
    user = currentActor;
    if (previous.version !== version) fail(409, 'Ticket changed; refresh before retry');
    await requireTicketAction(trx, user, previous, 'handle');
    if (previous.acknowledged_at || previous.status === 'RESOLVED' || previous.status === 'CLOSED') {
      fail(409, 'Ticket cannot be acknowledged');
    }
    const now = new Date();
    await updateTicketById(
      previous.id,
      {
        acknowledged_at: now,
        version: previous.version + 1,
        updated_at: now,
      },
      trx
    );
    await insertTicketHistory(
      {
        ticket_id: previous.id,
        actor_id: user.id,
        event_type: 'ACKNOWLEDGED',
        new_value: now.toISOString(),
      },
      trx
    );
    await insertAuditLog(
      {
        actor_id: user.id,
        action: 'TICKET_ACKNOWLEDGED',
        entity_type: 'ticket',
        entity_id: String(previous.id),
      },
      trx
    );
    return presentRouting(trx, user, await findTicketById(previous.id, trx));
  });
}

export async function updateTicketStatusForUser(
  user,
  ticketId,
  { version, status, message, reason },
  database = db
) {
  const fiveStates = fiveStateWorkflowEnabled();
  const isReporterTransition = fiveStates && ['CLOSED', 'IN_PROGRESS'].includes(status);

  if (!STAFF_ROLES.includes(user.role) && !isReporterTransition) {
    fail(403, 'Staff role required');
  }
  return database.transaction(async trx => {
    const previous = await findTicketByIdForUpdate(ticketId, trx);
    if (!previous) fail(404, 'Ticket not found');
    const currentActor = await findActiveUserForShare(user.id, {}, trx);
    if (!currentActor) fail(401, 'Account inactive');
    user = currentActor;
    if (previous.version !== version) fail(409, 'Ticket changed; refresh before retry');
    if (previous.status === 'CLOSED') {
      fail(409, 'Closed tickets cannot be changed', 'INVALID_TICKET_STATE');
    }

    assertStatusTransition(previous.status, status, { fiveStates });

    // In 5-state mode, RESOLVED -> CLOSED or RESOLVED -> IN_PROGRESS (reopen) requires reporter or ADMIN.
    if (previous.status === 'RESOLVED' && ['CLOSED', 'IN_PROGRESS'].includes(status)) {
      if (user.id !== previous.reporter_id && user.role !== 'ADMIN') {
        fail(403, 'Only the reporter or administrator can confirm or reopen a resolved ticket', 'ACTION_FORBIDDEN');
      }
      if (status === 'IN_PROGRESS' && (!reason || reason.length > 1000)) {
        fail(400, 'Reopen reason is required', 'INVALID_INPUT');
      }
    } else {
      if (!STAFF_ROLES.includes(user.role)) fail(403, 'Staff role required');
      await requireTicketAction(trx, user, previous, 'handle');
    }

    const now = new Date();
    const changes = { status, version: previous.version + 1, updated_at: now };
    let slaPauseNote = null;
    if (changes.status === 'PENDING_USER') {
      changes.pending_user_started_at = now;
    } else if (previous.status === 'PENDING_USER' && changes.status === 'IN_PROGRESS') {
      const pauseCompensation = calculateSlaPauseExtension(previous, now);
      changes.pending_user_started_at = pauseCompensation.pending_user_started_at;
      changes.sla_paused_seconds = pauseCompensation.sla_paused_seconds;
      if (pauseCompensation.resolution_deadline_at) {
        changes.resolution_deadline_at = pauseCompensation.resolution_deadline_at;
      }
      if (pauseCompensation.extended_seconds > 0) {
        slaPauseNote = `sla_extended_seconds:${pauseCompensation.extended_seconds}`;
      }
    }
    if (changes.status === 'RESOLVED') {
      const subtasks = await listTicketSubtasks(previous.id, trx);
      assertParentCanResolveWithSubtasks(subtasks);
      if (!previous.resolved_at) {
        changes.resolved_at = now;
      }
    }
    if (changes.status === 'CLOSED') {
      changes.closed_at = now;
    }
    await applyWorkLifecycle(trx,previous,status,message,now,user);
    await updateTicketById(previous.id, changes, trx);

    const optionalCommentText = message || (previous.status === 'RESOLVED' && status === 'IN_PROGRESS' ? reason : null);
    if (optionalCommentText) {
      const commentId = await insertTicketComment(
        {
          ticket_id: previous.id,
          author_id: user.id,
          message: optionalCommentText,
          visibility: 'public',
        },
        trx
      );
      await insertTicketHistory(
        {
          ticket_id: previous.id,
          actor_id: user.id,
          event_type: 'COMMENT_ADDED',
          new_value: String(commentId),
        },
        trx
      );
      if (STAFF_ROLES.includes(user.role) && previous.reporter_id !== user.id && !previous.first_response_at) {
        await markTicketFirstResponseIfNull(previous.id, now, trx);
      }
    }

    const eventType =
      previous.status === 'IN_PROGRESS' && status === 'PENDING_USER'
        ? 'INFORMATION_REQUESTED'
        : previous.status === 'PENDING_USER' && status === 'IN_PROGRESS'
          ? 'WORK_RESUMED'
          : previous.status === 'RESOLVED' && status === 'IN_PROGRESS'
            ? 'REOPENED'
            : status === 'CLOSED'
              ? 'CLOSED'
              : 'STATUS_CHANGED';

    const historyNote = [reason, slaPauseNote].filter(Boolean).join(' | ') || undefined;

    await insertTicketHistory(
      {
        ticket_id: previous.id,
        actor_id: user.id,
        event_type: eventType,
        old_value: previous.status,
        new_value: changes.status,
        ...(historyNote ? { note: historyNote } : {}),
      },
      trx
    );
    if (previous.reporter_id !== user.id) await createNotifications(trx, [{ recipient_id: previous.reporter_id,
      ticket_id: previous.id, notification_type: status === 'RESOLVED' ? 'RESOLVED' : status === 'PENDING_USER' ? 'INFORMATION_REQUESTED' : 'STATUS_CHANGED',
      title: status === 'RESOLVED' ? 'Yêu cầu đã được xử lý' : status === 'PENDING_USER' ? 'IT cần bạn bổ sung thông tin' : 'Yêu cầu đã cập nhật trạng thái',
      message: `Ticket ${previous.ticket_code}`, deduplication_key: `status:${previous.id}:${changes.version}:${previous.reporter_id}` }]);
    return presentRouting(trx, user, await findTicketById(previous.id, trx));
  });
}
