import { displayName, redactSensitiveText } from '../utils/privacy.js';

const privateKeys = /(^|_)(email|google_sub)$/i;
export function projectPrivateResponse(value, { allowEmail = false } = {}) {
  if (value === null || value === undefined || value instanceof Date) return value;
  if (Array.isArray(value)) return value.map(item => projectPrivateResponse(item, { allowEmail }));
  if (typeof value === 'object') return Object.fromEntries(Object.entries(value)
    .filter(([key]) => key !== 'google_sub' && (!privateKeys.test(key) || (allowEmail && key === 'email')))
    .map(([key, item]) => [key, key === 'email' && allowEmail ? item
      : /(^|_)(full_name|sender_name|recipient_name|author_name|reporter_name|assignee_name)$/.test(key)
        ? (item == null ? item : displayName(item)) : projectPrivateResponse(item, { allowEmail })]));
  return typeof value === 'string' ? redactSensitiveText(value) : value;
}
export function privacyResponse(req, res, next) {
  const json = res.json.bind(res);
  res.json = value => {
    const path = req.originalUrl.split('?')[0];
    const allowEmail = path === '/api/v1/auth/me'
      || (path.startsWith('/api/v1/users') && req.user?.role === 'ADMIN');
    return json(projectPrivateResponse(value, { allowEmail }));
  };
  next();
}
