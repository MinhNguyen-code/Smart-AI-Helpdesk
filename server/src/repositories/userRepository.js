import { db } from '../db/index.js';

export const PUBLIC_USER_FIELDS = ['id', 'email', 'full_name', 'role', 'is_active', 'google_sub'];

export function findActiveUserById(id, columns = null, client = db) {
  const query = client('users').where({ id, is_active: true });
  if (columns) query.select(columns);
  return query.first();
}

export function findActiveUserForShare(id, extraWhere = {}, client = db) {
  return client('users').where({ id, is_active: true, ...extraWhere }).forShare().first();
}

export function findActiveUserByEmailForUpdate(email, client = db) {
  return client('users').where({ email, is_active: true }).forUpdate().first();
}
export function findUserByGoogleSubForUpdate(sub, client = db) {
  return client('users').where({ google_sub: sub }).forUpdate().first();
}

export function findUserByEmail(email, client = db) {
  return client('users').where({ email }).first();
}

export function findUserByIdForUpdate(id, client = db) {
  return client('users').where({ id }).forUpdate().first();
}

export function findPublicUserById(id, client = db) {
  return client('users').where({ id }).select(PUBLIC_USER_FIELDS).first();
}

export function listPublicUsers(client = db) {
  return client('users').select(PUBLIC_USER_FIELDS).orderBy('id');
}

export function listActiveItAgents(columns = ['id', 'full_name'], orderBy = 'full_name', client = db) {
  return client('users').where({ role: 'IT_AGENT', is_active: true }).select(columns).orderBy(orderBy);
}

export function findActiveItAgentById(id, client = db) {
  return client('users').where({ id, role: 'IT_AGENT', is_active: true }).first();
}

export function listActiveStaffUsers(client = db) {
  return client('users').where({ is_active: true }).whereIn('role', ['ADMIN', 'IT_AGENT']);
}

export function pluckActiveAdminIds(client = db) {
  return client('users').where({ role: 'ADMIN', is_active: true }).pluck('id');
}

export function findUserNamesByIds(ids, client = db) {
  if (!ids.length) return Promise.resolve([]);
  return client('users').whereIn('id', ids).select('id', 'full_name');
}

export function findUserFullNameById(id, client = db) {
  return client('users').where('id', id).select('full_name').first();
}

export async function insertUser(fields, client = db) {
  const [id] = await client('users').insert(fields);
  return id;
}

export function updateUserById(id, fields, client = db) {
  return client('users').where({ id }).update(fields);
}
