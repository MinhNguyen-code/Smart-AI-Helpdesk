import path from 'node:path';

const PNG_MAGIC = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const JPEG_MAGIC = Buffer.from([255, 216, 255]);

/**
 * Inspects file header magic bytes to verify genuine PNG, JPEG, or WebP content.
 */
export function detectImageMimeType(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 12) {
    if (Buffer.isBuffer(bytes) && bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_MAGIC)) return 'image/png';
    if (Buffer.isBuffer(bytes) && bytes.length >= 3 && bytes.subarray(0, 3).equals(JPEG_MAGIC)) return 'image/jpeg';
    return null;
  }
  if (bytes.subarray(0, 8).equals(PNG_MAGIC)) return 'image/png';
  if (bytes.subarray(0, 3).equals(JPEG_MAGIC)) return 'image/jpeg';
  if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

/**
 * Sanitizes an uploaded filename to prevent path traversal or control characters.
 */
export function sanitizeAttachmentFilename(originalname) {
  return path.basename(String(originalname || '')).replace(/[\x00-\x1f\x7f]/g, '').slice(0, 255) || 'image';
}
