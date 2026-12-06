import { db } from '../db/index.js';
import { fail } from '../errors/AppError.js';
import { findRequestById, findRequestIdentity, listRequests, lockRequest } from '../repositories/accessRequestRepository.js';
import { insertAuditLog } from '../repositories/auditRepository.js';
import { displayName } from '../utils/privacy.js';
import { assertAdminForWrite } from './userService.js';

export async function requestAccountAccess(claims, database = db) {
  const email = claims.email.trim().toLowerCase();
  const execute = () => database.transaction(async trx => {
    let row = await findRequestIdentity(email, claims.sub, trx);
    if (row && (row.email !== email || row.google_sub !== claims.sub)) fail(403, 'Account identity conflict', 'ACCOUNT_IDENTITY_CONFLICT');
    if (!row) {
      const [id] = await trx('account_access_requests').insert({
        email, google_sub: claims.sub, full_name: displayName(claims.name, 'Người yêu cầu'),
        status: 'PENDING_APPROVAL',
      });
      await insertAuditLog({ actor_id: null, action: 'ACCOUNT_ACCESS_REQUESTED', entity_type: 'account_access_request',
        entity_id: String(id), safe_metadata: { status: 'PENDING_APPROVAL' } }, trx);
      row = await findRequestById(id, trx);
    }
    return { pendingAccess: true, requestId: row.id, status: row.status };
  });
  for (let attempt=0;;attempt++) {
    try { return await execute(); }
    catch (error) {
      if (attempt>=2 || !['ER_DUP_ENTRY','ER_LOCK_DEADLOCK','ER_LOCK_WAIT_TIMEOUT'].includes(error.code)) throw error;
      await new Promise(resolve=>setTimeout(resolve,25*(attempt+1)));
    }
  }
}

export async function getOwnAccessRequest(onboarding, database = db) {
  if (!onboarding?.requestId) return { status: 'NO_REQUEST' };
  const row = await findRequestById(onboarding.requestId, database);
  return { status: row?.status || 'NO_REQUEST' };
}
export async function getAccessRequests(actor, database = db) {
  if (actor?.role !== 'ADMIN') fail(403, 'Admin role required');
  return listRequests(database);
}
export async function reviewAccessRequest(actor, { id, decision, version }, database = db) {
  if (actor?.role !== 'ADMIN') fail(403, 'Admin role required');
  return database.transaction(async trx => {
    await assertAdminForWrite(actor.id, trx);
    const request = await lockRequest(id, trx);
    if (!request) fail(404, 'Request not found');
    if (request.status !== 'PENDING_APPROVAL' || request.version !== version) fail(409, 'Request has already changed', 'VERSION_CONFLICT');
    let userId = null;
    if (decision === 'APPROVE') {
      const existing = await trx('users').where({ email: request.email }).forUpdate().first();
      if (existing) {
        if (!existing.is_active || (existing.google_sub && existing.google_sub !== request.google_sub)) {
          fail(409, 'Existing account requires a separate administrator review', 'ACCOUNT_IDENTITY_CONFLICT');
        }
        userId = existing.id; // Never overwrite an existing account's role/status/identity.
      } else {
        const [id] = await trx('users').insert({ email: request.email, full_name: request.full_name,
          google_sub: request.google_sub, role: 'END_USER', is_active: true });
        userId = id;
      }
    }
    const status = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    await trx('account_access_requests').where({ id }).update({ status, version: version + 1,
      approved_user_id: userId, reviewed_by: actor.id, reviewed_at: new Date(), updated_at: new Date() });
    await insertAuditLog({ actor_id: actor.id, action: `ACCOUNT_ACCESS_${status}`, entity_type: 'account_access_request',
      entity_id: String(id), safe_metadata: { status, ...(userId ? { user_id: userId, default_role: 'END_USER' } : {}) } }, trx);
    return { id, status, version: version + 1 };
  });
}
