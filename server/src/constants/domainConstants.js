export const USER_ROLES = Object.freeze(['ADMIN', 'IT_AGENT', 'END_USER']);
export const STAFF_ROLES = Object.freeze(['ADMIN', 'IT_AGENT']);

export const PRIORITY_LEVELS = Object.freeze(['P1', 'P2', 'P3', 'P4']);
export const LEGACY_PRIORITY_MAP = Object.freeze({ URGENT: 'P1', NORMAL: 'P3' });

export const IMPACT_LEVELS = Object.freeze(['individual', 'department', 'organization']);

export const TICKET_STATUSES = Object.freeze(['OPEN', 'IN_PROGRESS', 'RESOLVED']);
export const FIVE_STATE_TICKET_STATUSES = Object.freeze([
  'OPEN',
  'IN_PROGRESS',
  'PENDING_USER',
  'RESOLVED',
  'CLOSED',
]);
export const ACTIVE_TICKET_STATUSES = Object.freeze(['OPEN', 'IN_PROGRESS', 'PENDING_USER']);
export const STATUS_TRANSITIONS = Object.freeze({
  OPEN: 'IN_PROGRESS',
  IN_PROGRESS: 'RESOLVED',
});
export const FIVE_STATE_TRANSITIONS = Object.freeze({
  OPEN: Object.freeze(['IN_PROGRESS']),
  IN_PROGRESS: Object.freeze(['PENDING_USER', 'RESOLVED']),
  PENDING_USER: Object.freeze(['IN_PROGRESS']),
  RESOLVED: Object.freeze(['CLOSED', 'IN_PROGRESS']),
});

export const COMMENT_VISIBILITIES = Object.freeze(['public', 'internal']);

export const TICKET_LIST_SORTS = Object.freeze(['newest', 'sla', 'priority', 'updated', 'oldest']);
export const TICKET_LIST_SCOPES = Object.freeze(['all', 'mine', 'team', 'review']);
export const TICKET_PAGE_SIZE = 30;

export const ROUTING_STATUSES = Object.freeze(['ASSIGNED', 'TEAM_QUEUE', 'REVIEW_REQUIRED']);

export const ALLOWED_IMAGE_MIME_TYPES = Object.freeze(['image/png', 'image/jpeg', 'image/webp']);

export const VIETNAMESE_NEGATION_PREFIXES = Object.freeze(['khong bi', 'khong con', 'da het', 'chua']);
export const ROUTING_NEGATION_PREFIXES = Object.freeze(['khong bi', 'khong con', 'chua', 'da het']);

export const ROUTING_DEFAULTS = Object.freeze([
  { code: 'NETWORK', name: 'IT Mạng', category: 'Mạng & Kết nối', keywords: ['mất mạng', 'wifi', 'wi-fi', 'router', 'switch', 'mạng lan'] },
  { code: 'APPLICATION_LMS', name: 'Ứng dụng / LMS', category: 'Phần mềm & Hệ thống LMS', keywords: ['lms', 'phần mềm'] },
  { code: 'HARDWARE_ONSITE', name: 'Phần cứng / Tại chỗ', category: 'Phần cứng & Thiết bị', keywords: ['máy in', 'bàn phím', 'hỏng màn hình'] },
  { code: 'ACCOUNT_ACCESS', name: 'Tài khoản / Quyền truy cập', category: 'Tài khoản & Quyền truy cập', keywords: ['mật khẩu', 'tài khoản', 'quyền truy cập'] },
]);
