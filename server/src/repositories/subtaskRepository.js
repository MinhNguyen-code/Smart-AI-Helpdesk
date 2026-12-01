import { db } from '../db/index.js';

export function listTicketSubtasks(ticketId, client = db) {
  return client('ticket_tasks as task')
    .leftJoin('support_units as unit', 'unit.id', 'task.unit_id')
    .leftJoin('users as assignee', 'assignee.id', 'task.assignee_id')
    .where('task.ticket_id', ticketId)
    .select(
      'task.*',
      'unit.name as unit_name',
      'unit.code as unit_code',
      'assignee.full_name as assignee_name'
    )
    .orderBy('task.id', 'asc');
}

export function findTicketSubtaskById(taskId, ticketId, client = db) {
  return client('ticket_tasks as task')
    .leftJoin('support_units as unit', 'unit.id', 'task.unit_id')
    .leftJoin('users as assignee', 'assignee.id', 'task.assignee_id')
    .where({ 'task.id': taskId, 'task.ticket_id': ticketId })
    .select(
      'task.*',
      'unit.name as unit_name',
      'unit.code as unit_code',
      'assignee.full_name as assignee_name'
    )
    .first();
}

export function findTicketSubtaskByIdForUpdate(taskId, ticketId, client = db) {
  return client('ticket_tasks').where({ id: taskId, ticket_id: ticketId }).forUpdate().first();
}

export async function insertTicketSubtask(fields, client = db) {
  const [id] = await client('ticket_tasks').insert(fields);
  return id;
}

export function updateTicketSubtaskById(taskId, fields, client = db) {
  return client('ticket_tasks').where('id', taskId).update(fields);
}
