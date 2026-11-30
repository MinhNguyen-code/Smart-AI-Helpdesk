import { fail } from '../errors/AppError.js';

export function parseIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    fail(400, 'Invalid date range');
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    fail(400, 'Invalid date range');
  }
  return date;
}

export function resolveDateRange(query = {}) {
  const end = query.endDate
    ? parseIsoDate(query.endDate)
    : new Date(new Date().toISOString().slice(0, 10));
  const start = query.startDate
    ? parseIsoDate(query.startDate)
    : new Date(end.getTime() - 6 * 86400000);
  const days = Math.round((end - start) / 86400000);
  if (days < 0 || days > 365) {
    fail(400, 'Date range must be 1–366 days');
  }
  return {
    start: start.toISOString().slice(0, 10),
    endExclusive: new Date(end.getTime() + 86400000).toISOString().slice(0, 10),
  };
}
