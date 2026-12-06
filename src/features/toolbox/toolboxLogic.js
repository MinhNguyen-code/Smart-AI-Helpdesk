export const TEXT_LIMIT = 128 * 1024;
export const FILE_LIMIT = 32 * 1024 * 1024;

export function boundedText(value, limit = TEXT_LIMIT) {
  if (typeof value !== 'string' || value.length > limit) throw new Error(`Nội dung tối đa ${Math.round(limit / 1024)} KiB ký tự.`);
  return value;
}

export function ipv4Number(value) {
  if (typeof value !== 'string' || !/^(0|[1-9]\d{0,2})(\.(0|[1-9]\d{0,2})){3}$/.test(value)) throw new Error('IPv4 không hợp lệ. Ví dụ: 192.168.1.10');
  const parts = value.split('.').map(Number);
  if (parts.some(n => n > 255)) throw new Error('Mỗi octet IPv4 phải từ 0 đến 255.');
  return parts.reduce((n, part) => n * 256 + part, 0);
}
const dotted = value => [24, 16, 8, 0].map(shift => Math.floor(value / 2 ** shift) % 256).join('.');

export function subnetInfo(value) {
  const parts = String(value).trim().split('/');
  if (parts.length !== 2 || !/^(0|[1-9]|[12]\d|3[0-2])$/.test(parts[1])) throw new Error('Nhập IPv4/CIDR với prefix 0–32, ví dụ 192.168.1.10/24.');
  const ip = ipv4Number(parts[0]);
  const prefix = Number(parts[1]), total = 2 ** (32 - prefix);
  const network = Math.floor(ip / total) * total, last = network + total - 1;
  const pointToPoint = prefix >= 31;
  return { address: dotted(ip), cidr: `${dotted(network)}/${prefix}`, prefix,
    netmask: dotted(2 ** 32 - total), wildcard: dotted(total - 1),
    network: dotted(network), lastAddress: dotted(last), broadcast: pointToPoint ? 'Không áp dụng (/31, /32)' : dotted(last),
    firstHost: dotted(pointToPoint ? network : network + 1), lastHost: dotted(pointToPoint ? last : last - 1),
    totalAddresses: total, usableHosts: pointToPoint ? total : total - 2,
    binary: parts[0].split('.').map(n => Number(n).toString(2).padStart(8, '0')).join('.'),
    note: prefix === 31 ? '/31: hai địa chỉ cho liên kết point-to-point.' : prefix === 32 ? '/32: một địa chỉ host.' : 'Số host truyền thống, trừ network và broadcast; chưa loại địa chỉ special-use.' };
}

export function passwordAssessment(value) {
  if (typeof value !== 'string' || value.length > 1024) throw new Error('Mật khẩu tối đa 1024 ký tự.');
  const length = [...value].length;
  const common = /^(password|matkhau|admin|qwerty|123456|letmein|welcome)/i.test(value) || /^(.)\1{3,}$/u.test(value) || /^(012345|123456|abcdef|qwerty)/i.test(value);
  const kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter(pattern => pattern.test(value)).length;
  const level = !length ? 'Chưa nhập' : common || length < 8 ? 'Yếu' : length >= 16 && kinds >= 2 ? 'Tốt theo tiêu chí cục bộ' : length >= 12 && kinds >= 3 ? 'Khá' : 'Cần cải thiện';
  return { length, level, common, suggestions: [length < 16 && 'Ưu tiên cụm mật khẩu riêng dài ít nhất 16 ký tự.', common && 'Tránh chuỗi phổ biến, tuần tự hoặc lặp lại.', 'Dùng mật khẩu riêng cho mỗi tài khoản và bật MFA nếu có.', 'Đây là heuristic cục bộ; không kiểm tra dữ liệu rò rỉ, không bảo đảm an toàn.'].filter(Boolean) };
}

export function formatJson(text) {
  boundedText(text);
  const parsed = JSON.parse(text);
  const result = JSON.stringify(parsed, null, 2);
  if (result.length > TEXT_LIMIT * 4) throw new Error('Kết quả JSON vượt giới hạn 512 KiB ký tự.');
  return { text: result, summary: `JSON hợp lệ · kiểu ${parsed === null ? 'null' : Array.isArray(parsed) ? 'array' : typeof parsed} · ${text.length} ký tự đầu vào.` };
}

export function analyzeLog(text) {
  boundedText(text);
  const lines = text.split(/\r?\n/);
  if (lines.length > 5000) throw new Error('Tối đa 5000 dòng log.');
  const counts = { error: 0, warning: 0, info: 0, other: 0 };
  const codes = new Map();
  for (const line of lines) {
    if (!line.trim()) continue;
    const level = /\b(error|fatal|critical|exception)\b/i.test(line) ? 'error' : /\b(warn|warning)\b/i.test(line) ? 'warning' : /\b(info|debug|trace)\b/i.test(line) ? 'info' : 'other';
    counts[level]++;
    for (const code of line.match(/\b(?:HTTP[ /:]*)?[45]\d{2}\b/gi) || []) {
      const key = code.match(/[45]\d{2}/)[0]; codes.set(key, (codes.get(key) || 0) + 1);
    }
  }
  return { lines: lines.length, counts, codes: [...codes].sort((a, b) => b[1] - a[1]).slice(0, 10),
    note: 'Rule từ khóa/cụm số 4xx–5xx, có thể nhầm mã ứng dụng. Không suy ra root cause. Không đưa raw log vào báo cáo.' };
}

export function testRegex(pattern, flags, text) {
  boundedText(text, 64 * 1024);
  boundedText(pattern, 500);
  if (!/^[gimsuyd]*$/.test(flags) || new Set(flags).size !== flags.length) throw new Error('Flags hợp lệ: g i m s u y d, không lặp.');
  const expression = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g');
  const matches = [];
  let match;
  while ((match = expression.exec(text)) !== null && matches.length < 200) {
    matches.push({ index: match.index, text: match[0].slice(0, 500) });
    if (!match[0].length) {
      const code = text.codePointAt(expression.lastIndex);
      expression.lastIndex += expression.unicode && code > 0xffff ? 2 : 1;
    }
  }
  return { matches, limited: matches.length === 200, note: 'Tối đa 200 kết quả. Nội dung khớp không tự đưa vào báo cáo.' };
}

export function textDiff(before, after) {
  boundedText(before, 64 * 1024); boundedText(after, 64 * 1024);
  const a = before === '' ? [] : before.split(/\r?\n/), b = after === '' ? [] : after.split(/\r?\n/);
  if (a.length > 500 || b.length > 500) throw new Error('Diff tối đa 500 dòng mỗi bên.');
  const dp = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
    dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const rows = []; let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) rows.push({ type: '=', text: a[i++], before: i, after: ++j });
    else if (j < b.length && (i === a.length || dp[i][j + 1] >= dp[i + 1][j])) rows.push({ type: '+', text: b[j++], after: j });
    else rows.push({ type: '-', text: a[i++], before: i });
  }
  return { rows, added: rows.filter(row => row.type === '+').length, removed: rows.filter(row => row.type === '-').length };
}

export function convertTimestamp(value, unit = 'seconds') {
  const input = String(value).trim(); let ms;
  if (/^-?\d+(\.\d+)?$/.test(input)) ms = Number(input) * (unit === 'milliseconds' ? 1 : 1000);
  else {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(input)) throw new Error('Dùng Unix timestamp hoặc ISO 8601 có timezone, ví dụ 2026-12-03T10:00:00+07:00.');
    const [year, month, day] = input.slice(0, 10).split('-').map(Number);
    if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) throw new Error('Ngày không tồn tại.');
    ms = Date.parse(input);
  }
  if (!Number.isFinite(ms) || !Number.isInteger(ms) || Math.abs(ms) > 8640000000000000) throw new Error('Timestamp ngoài phạm vi hỗ trợ hoặc nhỏ hơn độ chính xác mili giây.');
  const date = new Date(ms);
  return { utc: date.toISOString(), unixSeconds: ms / 1000, unixMilliseconds: ms,
    vietnam: date.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }), timezone: 'Asia/Ho_Chi_Minh (UTC+7)' };
}

export async function sha256File(file, cryptoApi = globalThis.crypto) {
  if (!file || !Number.isFinite(file.size) || file.size < 0 || file.size > FILE_LIMIT) throw new Error('Chọn file tối đa 32 MiB.');
  if (!cryptoApi?.subtle) throw new Error('Trình duyệt chưa hỗ trợ SHA-256 trong secure context.');
  const buffer = await file.arrayBuffer();
  const digest = await cryptoApi.subtle.digest('SHA-256', buffer);
  return { name: file.name, bytes: file.size, sha256: [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('') };
}

export function supportReport(rows, notes = '') {
  boundedText(notes, 2000);
  const selected = rows.filter(row => row.selected).slice(0, 30);
  return ['BÁO CÁO KỸ THUẬT · SMART IT HELPDESK', 'Chỉ gồm kết quả được người dùng chọn; không tự xác nhận root cause.',
    ...selected.map(row => `\n${row.title}\nNguồn: ${row.source} · ${row.at}\n${row.detail}`), notes.trim() ? `\nGhi nhận do người dùng cung cấp:\n${notes.trim()}` : ''].filter(Boolean).join('\n');
}
