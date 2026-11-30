import { db } from '../db/index.js';

export function insertAuditLog({ actor_id, action, entity_type, entity_id, safe_metadata = undefined }, client = db) {
  const row = { actor_id, action, entity_type, entity_id };
  if (safe_metadata !== undefined) {
    row.safe_metadata = typeof safe_metadata === 'string' || safe_metadata === null
      ? safe_metadata
      : JSON.stringify(safe_metadata);
  }
  return client('audit_logs').insert(row);
}
