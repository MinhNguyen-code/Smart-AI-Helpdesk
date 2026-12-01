import { randomUUID } from 'node:crypto';
import { EMAIL_ADDRESS_PATTERN } from '../integrations/smtpTransport.js';
import {
  claimNextEmailOutboxRow,
  updateLeasedEmailOutboxRow,
} from '../repositories/emailOutboxRepository.js';
import { findNotificationWithRecipient } from '../repositories/notificationRepository.js';

export async function processEmailOutbox(database, send, now = new Date(), notificationId = null) {
  const lease = randomUUID();
  const claimed = await claimNextEmailOutboxRow(lease, now, notificationId, database);
  if (!claimed) return { processed: 0 };

  const notification = await findNotificationWithRecipient(claimed.notification_id, database);
  try {
    if (!notification?.is_active || !EMAIL_ADDRESS_PATTERN.test(notification.email)) {
      await updateLeasedEmailOutboxRow(
        claimed.id,
        lease,
        { status: 'skipped', locked_until: null, lease_token: null, updated_at: now },
        database
      );
      return { processed: 1, skipped: 1 };
    }
    const info = await send({
      to: notification.email,
      subject: notification.title,
      text: notification.message,
    });
    if (!info?.accepted?.includes(notification.email)) {
      throw Object.assign(new Error('SMTP recipient not accepted'), { code: 'NOT_ACCEPTED' });
    }
    await updateLeasedEmailOutboxRow(
      claimed.id,
      lease,
      {
        status: 'sent',
        sent_at: new Date(),
        locked_until: null,
        lease_token: null,
        last_error_code: null,
        updated_at: new Date(),
      },
      database
    );
    return { processed: 1, sent: 1 };
  } catch (error) {
    const retry = claimed.attempts < 8;
    const delay = Math.min(3600, 30 * 2 ** (claimed.attempts - 1));
    await updateLeasedEmailOutboxRow(
      claimed.id,
      lease,
      {
        status: retry ? 'pending' : 'failed',
        next_attempt_at: new Date(Date.now() + delay * 1000),
        locked_until: null,
        lease_token: null,
        last_error_code: String(error.code || 'SEND_FAILED').slice(0, 64),
        updated_at: new Date(),
      },
      database
    );
    return { processed: 1, retried: Number(retry), failed: Number(!retry) };
  }
}
