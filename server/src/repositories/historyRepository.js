import { db } from '../db/index.js';

export function insertTicketHistory(fields, client = db) {
  return client('ticket_history').insert(fields);
}

export function listTicketHistory(ticketId, publicOnly = false, client = db) {
  const history = client('ticket_history as event')
    .where('event.ticket_id', ticketId)
    .select('event.*');
  if (publicOnly) {
    history.whereNotIn('event.event_type', ['ROUTED', 'SUBTASK_CREATED', 'SUBTASK_UPDATED']);
    // A comment event includes its actor, timestamp and comment ID. Only expose it when
    // the referenced comment is public; orphaned comment events remain staff-only.
    history.where(builder =>
      builder.whereNot('event.event_type', 'COMMENT_ADDED').orWhereExists(
        client('ticket_comments as visible_comment')
          .select(client.raw('1'))
          .whereColumn('visible_comment.id', 'event.new_value')
          .where('visible_comment.ticket_id', ticketId)
          .where('visible_comment.visibility', 'public')
      )
    );
  }
  return history.orderBy('event.id');
}
