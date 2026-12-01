import {
  downloadTicketAttachment,
  uploadTicketAttachment,
} from '../services/attachmentService.js';
import { validateUploadedImageFile } from '../validators/ticketValidator.js';

export async function handleUploadTicketAttachment(req, res) {
  const file = validateUploadedImageFile(req.file);
  const attachment = await uploadTicketAttachment(req.user, req.params.id, file);
  res.status(201).json(attachment);
}

export async function handleDownloadTicketAttachment(req, res) {
  const { mimeType, originalFilename, contents } = await downloadTicketAttachment(
    req.user,
    req.params.id,
    req.params.attachmentId
  );
  res.set('Content-Type', mimeType);
  res.set(
    'Content-Disposition',
    `attachment; filename="attachment"; filename*=UTF-8''${encodeURIComponent(originalFilename)}`
  );
  res.set('X-Content-Type-Options', 'nosniff');
  res.send(contents);
}
