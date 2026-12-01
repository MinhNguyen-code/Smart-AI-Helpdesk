export const ALIAS_CATALOG_VERSION = 1;

/**
 * Curated, narrowly-scoped Vietnamese technical alias catalog (Phase A).
 * Keys are normalized rule keywords (`normalizePhrase(rule.keyword)`).
 * Values are arrays of normalized synonym phrases that map strictly to the same concept.
 */
export const TRIAGE_ALIAS_CATALOG = Object.freeze({
  'server sap': Object.freeze([
    'may chu bi sap',
    'may chu sap',
    'he thong may chu sap',
    'sap may chu',
  ]),
  'mat mang': Object.freeze([
    'rot mang',
    'dut cap mang',
    'mat ket noi mang',
    'ngat ket noi mang',
  ]),
  'khong vao duoc lms': Object.freeze([
    'khong truy cap duoc lms',
    'lms khong truy cap duoc',
    'lms khong vao duoc',
  ]),
  'loi dang nhap': Object.freeze([
    'khong dang nhap duoc',
    'dang nhap bi loi',
    'loi login',
  ]),
  'may in': Object.freeze([
    'thiet bi in',
    'may in hong',
  ]),
});

export const FUZZY_BUDGET = Object.freeze({
  MAX_RULES: 500,
  MAX_TOKENS: 2048,
  MAX_COMPARISONS: 50000,
  MIN_TOKEN_LENGTH: 5,
  MIN_QUALITY_THRESHOLD: 0.7,
  MAX_EVIDENCE_MATCHES: 32,
});

export const NON_FUZZY_TOKENS = new Set([
  'khong',
  'chua',
  'het',
  'lms',
  'vpn',
  'dns',
  'ssh',
  'rdp',
  'lan',
  'wan',
  'wifi',
  'http',
  'https',
  'smtp',
  'oidc',
]);
