export function maskEmail(value = '') {
  const email = String(value);
  const at = email.lastIndexOf('@');
  return at > 0 ? `${email.slice(0, 1)}•••@${email.slice(at + 1)}` : '•••';
}
export function displayName(value, fallback = 'Thành viên') {
  const text = String(value || '').trim();
  return text && !text.includes('@') ? text : fallback;
}
