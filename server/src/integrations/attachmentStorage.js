import { mkdir, open, unlink } from 'node:fs/promises';
import path from 'node:path';
import config from '../config/index.js';

const uploadRoot = path.resolve(config.upload.dir);

export function resolveAttachmentPath(storedFilename) {
  return path.join(uploadRoot, storedFilename);
}

export async function writeAttachmentWithTransaction(storedFilename, buffer, transactionTask) {
  const target = resolveAttachmentPath(storedFilename);
  await mkdir(uploadRoot, { recursive: true });
  const file = await open(target, 'wx', 0o600);
  try {
    await file.writeFile(buffer);
    return await transactionTask();
  } catch (error) {
    await unlink(target).catch(() => {});
    throw error;
  } finally {
    await file.close();
  }
}

export async function readAttachmentBytes(storedFilename) {
  const file = await open(resolveAttachmentPath(storedFilename), 'r');
  try {
    return await file.readFile();
  } finally {
    await file.close();
  }
}
