import { db } from '../db/index.js';

export function listActiveCategories(client = db) {
  return client('categories').where({ is_active: true }).select('id', 'name');
}

export function findActiveCategoryById(id, client = db) {
  return client('categories').where({ id, is_active: true }).first();
}
