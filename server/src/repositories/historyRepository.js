import { db } from '../db/index.js';

export function insertTicketHistory(fields, client = db) {
  return client('ticket_history').insert(fields);
}

export function listTicketHistory(ticketId, publicOnly = false, client = db) {
  const history = client('ticket_history as event')
    .where('event.ticket_id', ticketId);
  if (publicOnly) {
    history.select('event.id','event.ticket_id','event.event_type','event.old_value','event.new_value','event.created_at');
    history.whereIn('event.event_type', ['CREATED','ACKNOWLEDGED','ASSIGNED','STATUS_CHANGED','ATTACHMENT_ADDED','COMMENT_ADDED','INFORMATION_REQUESTED','WORK_RESUMED','RESOLVED','REOPENED','CLOSED']);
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
  } else history.select('event.*');
  return history.orderBy('event.id');
}
