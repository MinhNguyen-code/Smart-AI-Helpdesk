import { db } from '../db/index.js';

export function listTicketComments(ticketId, publicOnly = false, client = db) {
  const query = client('ticket_comments as comment')
    .leftJoin('users as author', 'author.id', 'comment.author_id')
    .where('comment.ticket_id', ticketId)
    .select('comment.*', 'author.full_name as author_name');
  if (publicOnly) {
    query.where('comment.visibility', 'public');
  }
  return query.orderBy('comment.id');
}

export async function insertTicketComment(fields, client = db) {
  const [id] = await client('ticket_comments').insert(fields);
  return id;
}

export function findTicketCommentById(id, client = db) {
  return client('ticket_comments').where({ id }).first();
}
