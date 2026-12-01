import { fail } from '../errors/AppError.js';
import { resolveDateRange } from '../utils/dateRange.js';

export function validateAnalyticsDateRange(query = {}) {
  return resolveDateRange(query);
}

export function validateHotspotQuery(query = {}) {
  const windowMinutes = query.windowMinutes === undefined ? 60 : Number(query.windowMinutes);
  const minTicketCount = query.minTicketCount === undefined ? 3 : Number(query.minTicketCount);

  if (
    !Number.isSafeInteger(windowMinutes) ||
    windowMinutes < 5 ||
    windowMinutes > 1440 ||
    !Number.isSafeInteger(minTicketCount) ||
    minTicketCount < 2 ||
    minTicketCount > 100
  ) {
    fail(400, 'Invalid hotspot detection parameters', 'INVALID_INPUT');
  }

  return { windowMinutes, minTicketCount };
}
