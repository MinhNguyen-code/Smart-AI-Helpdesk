import { randomUUID } from 'node:crypto';
import { db } from '../db/index.js';
import { fail } from '../errors/AppError.js';
import {
  readAttachmentBytes,
  writeAttachmentWithTransaction,
} from '../integrations/attachmentStorage.js';
import {
  findTicketAttachmentForDownload,
  findTicketAttachmentMetadataById,
  insertTicketAttachment,
} from '../repositories/attachmentRepository.js';
import { insertTicketHistory } from '../repositories/historyRepository.js';
import {
  findAuthorizedTicketById,
  findAuthorizedTicketByIdForUpdate,
} from '../repositories/ticketRepository.js';
import { sanitizeAttachmentFilename } from '../utils/imageSignature.js';
import { requireTicketAction } from './routingService.js';

export async function uploadTicketAttachment(user, ticketId, file, database = db) {
  const ticket = await findAuthorizedTicketById(ticketId, user, database);
  if (!ticket) fail(404, 'Ticket not found');
  await requireTicketAction(database, user, ticket, 'attach');

  const safeName = sanitizeAttachmentFilename(file.originalname);
  const storedName = randomUUID();

  return writeAttachmentWithTransaction(storedName, file.buffer, () =>
    database.transaction(async trx => {
      const current = await findAuthorizedTicketByIdForUpdate(ticket.id, user, trx);
      if (!current) fail(404, 'Ticket not found');
      await requireTicketAction(trx, user, current, 'attach');
      const id = await insertTicketAttachment(
        {
          ticket_id: ticket.id,
          uploaded_by: user.id,
          original_filename: safeName,
          stored_filename: storedName,
          mime_type: file.mimetype,
          size_bytes: file.size,
        },
        trx
      );
      await insertTicketHistory(
        {
          ticket_id: ticket.id,
          actor_id: user.id,
          event_type: 'ATTACHMENT_ADDED',
          new_value: String(id),
        },
        trx
      );
      return findTicketAttachmentMetadataById(id, trx);
    })
  );
}

export async function downloadTicketAttachment(user, ticketId, attachmentId, database = db) {
  const ticket = await findAuthorizedTicketById(ticketId, user, database);
  if (!ticket) fail(404, 'Ticket not found');
  const attachment = await findTicketAttachmentForDownload(attachmentId, ticket.id, database);
  if (!attachment) fail(404, 'Attachment not found');
  const contents = await readAttachmentBytes(attachment.stored_filename);
  return {
    mimeType: attachment.mime_type,
    originalFilename: attachment.original_filename,
    contents,
  };
}
