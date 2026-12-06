import { db } from '../db/index.js';
import { fail } from '../errors/AppError.js';
import { insertAuditLog } from '../repositories/auditRepository.js';
import {
  findPublicUserById,
  findUserByEmail,
  findUserByIdForUpdate,
  insertUser,
  listPublicUsers,
  updateUserById,
} from '../repositories/userRepository.js';

export function presentUser(row) {
  return {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    role: row.role,
    is_active: Boolean(row.is_active),
    google_linked: Boolean(row.google_sub),
  };
}

export async function assertAdminForWrite(actorId, trx) {
  const admins = await trx('users').where({ role: 'ADMIN', is_active: true }).orderBy('id').forUpdate();
  if (!admins.some(user => user.id === actorId)) fail(403, 'Admin role required');
  return admins;
}

export async function listUsers(database = db) {
  const rows = await listPublicUsers(database);
  return rows.map(presentUser);
}

export async function approveUser({ email, role }, adminUserId, database = db) {
  try {
    const row = await database.transaction(async trx => {
      await assertAdminForWrite(adminUserId, trx);
      if (await findUserByEmail(email, trx)) fail(409, 'User already approved');
      const id = await insertUser(
        {
          email,
          full_name: 'Pending Google sign-in',
          role,
          is_active: true,
        },
        trx
      );
      await insertAuditLog(
        {
          actor_id: adminUserId,
          action: 'USER_APPROVED',
          entity_type: 'user',
          entity_id: String(id),
          safe_metadata: { role },
        },
        trx
      );
      return findPublicUserById(id, trx);
    });
    return presentUser(row);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') fail(409, 'User already approved');
    throw error;
  }
}

export async function updateUserRoleAndStatus({ id, role, is_active }, adminUserId, database = db) {
  const row = await database.transaction(async trx => {
    const admins = await assertAdminForWrite(adminUserId, trx);
    const before = await findUserByIdForUpdate(id, trx);
    if (!before) fail(404, 'User not found');
    if (before.role === 'ADMIN' && before.is_active && (role !== 'ADMIN' || !is_active) && admins.length <= 1) {
      fail(409, 'At least one active administrator is required', 'LAST_ADMIN_REQUIRED');
    }
    await updateUserById(id, { role, is_active, updated_at: new Date() }, trx);
    await insertAuditLog(
      {
        actor_id: adminUserId,
        action: 'USER_UPDATED',
        entity_type: 'user',
        entity_id: String(id),
        safe_metadata: {
          old_role: before.role,
          new_role: role,
          old_active: Boolean(before.is_active),
          new_active: is_active,
        },
      },
      trx
    );
    return findPublicUserById(id, trx);
  });
  return presentUser(row);
}
