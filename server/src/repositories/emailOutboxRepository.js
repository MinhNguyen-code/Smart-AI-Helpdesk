import { db } from '../db/index.js';

export function insertEmailOutboxRow(notificationId, nextAttemptAt = new Date(), client = db) {
  return client('email_outbox').insert({
    notification_id: notificationId,
    next_attempt_at: nextAttemptAt,
  });
}

export async function claimNextEmailOutboxRow(leaseToken, now = new Date(), notificationId = null, client = db) {
  return client.transaction(async trx => {
    const query = trx('email_outbox').where(builder =>
      builder
        .where('status', 'pending')
        .where('next_attempt_at', '<=', now)
        .orWhere(inner => inner.where('status', 'sending').where('locked_until', '<=', now))
    );
    if (notificationId !== null) query.where('notification_id', notificationId);
    const row = await query.orderBy('id').forUpdate().skipLocked().first();
    if (!row) return null;
    await trx('email_outbox')
      .where('id', row.id)
      .update({
        status: 'sending',
        attempts: row.attempts + 1,
        lease_token: leaseToken,
        locked_until: new Date(now.getTime() + 120000),
        updated_at: now,
      });
    return { ...row, attempts: row.attempts + 1 };
  });
}

export function updateLeasedEmailOutboxRow(id, leaseToken, fields, client = db) {
  return client('email_outbox').where({ id, lease_token: leaseToken }).update(fields);
}
