import { db } from '../db/index.js';

const ATTACHMENT_METADATA_COLUMNS = ['id', 'original_filename', 'mime_type', 'size_bytes', 'created_at'];

export function listTicketAttachments(ticketId, client = db) {
  return client('ticket_attachments')
    .where('ticket_id', ticketId)
    .select(ATTACHMENT_METADATA_COLUMNS)
    .orderBy('id');
}

export async function insertTicketAttachment(fields, client = db) {
  const [id] = await client('ticket_attachments').insert(fields);
  return id;
}

export function findTicketAttachmentMetadataById(id, client = db) {
  return client('ticket_attachments')
    .where({ id })
    .select(ATTACHMENT_METADATA_COLUMNS)
    .first();
}

export function findTicketAttachmentForDownload(attachmentId, ticketId, client = db) {
  return client('ticket_attachments')
    .where({ id: attachmentId, ticket_id: ticketId })
    .first();
}
