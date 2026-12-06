import { db } from '../db/index.js';
export const findRequestById = (id, client = db) => client('account_access_requests').where({ id }).first();
export const lockRequest = (id, client = db) => client('account_access_requests').where({ id }).forUpdate().first();
export const findRequestIdentity = (email, sub, client = db) => client('account_access_requests')
  .where(builder => builder.where({ email }).orWhere({ google_sub: sub })).forUpdate().first();
export const listRequests = (client = db) => client('account_access_requests')
  .select('id', 'email', 'full_name', 'status', 'version', 'created_at', 'reviewed_at')
  .orderByRaw("status = 'PENDING_APPROVAL' DESC").orderBy('id', 'desc').limit(100);
