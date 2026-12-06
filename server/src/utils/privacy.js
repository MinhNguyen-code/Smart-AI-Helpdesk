const EMAIL = /[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
export function maskEmail(value) {
  const email = String(value || '');
  const at = email.lastIndexOf('@');
  return at > 0 ? `${email.slice(0, 1)}•••@${email.slice(at + 1)}` : '•••';
}
export function redactEmails(value) {
  return typeof value === 'string' ? value.replace(EMAIL, maskEmail) : value;
}
export function displayName(value, fallback = 'Thành viên') {
  const text = String(value || '').trim();
  return text && !text.includes('@') ? redactSensitiveText(text).slice(0, 255) : fallback;
}
export function redactSensitiveText(value) {
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(String(value || ''))) return '[Nội dung chứa khóa riêng đã được ẩn]';
  return String(redactEmails(value || ''))
    .replace(/\b(?:AIza[\w-]{20,}|GOCSPX-[\w-]+|gh[pousr]_[\w]+|github_pat_[\w]+)\b/g, '[đã ẩn]')
    .replace(/\b(password|mat khau|mật khẩu|otp|api[_ -]?key|client[_ -]?secret|session[_ -]?secret|db[_ -]?password|authorization)\s*[:=]\s*\S+/gi, '$1: [đã ẩn]')
    .replace(/\bBearer\s+[A-Za-z0-9._~-]+/gi, 'Bearer [đã ẩn]');
}
