import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyPriority,
  normalizePhrase,
  calculateDeadlines,
  assertStatusTransition,
} from '../../src/policies/ticketPolicy.js';

const standardRules = [
  { id: 1, keyword: 'server sập', priority: 'P1', is_active: true },
  { id: 2, keyword: 'mất mạng', priority: 'P1', is_active: true },
  { id: 3, keyword: 'không vào được LMS', priority: 'P1', is_active: true },
  { id: 4, keyword: 'lỗi đăng nhập', priority: 'P2', is_active: true },
  { id: 5, keyword: 'máy in', priority: 'P3', is_active: true },
  { id: 6, keyword: 'lỗi nhỏ', priority: 'P4', is_active: true },
];

test('Vietnamese normalization handles decomposed accents and đ', () => {
  assert.equal(normalizePhrase('ĐƯỜNG—truyền!'.normalize('NFD')), 'duong truyen');
});

test('Urgent rules match complete phrases and retain independent evidence', () => {
  const rule = { id: 1, keyword: 'server sập', priority: 'P1', is_active: true };
  const ticket = { title: 'SERVER: SẬP!', description: '', impact: 'individual' };
  const result = classifyPriority(ticket, [rule]);
  assert.equal(result.priority, 'P1');
  assert.equal(result.evidence.version, 2);
  assert.equal(result.evidence.source, 'rule_exact');
  assert.equal(result.evidence.match_method, 'exact');
  assert.equal(result.evidence.match_quality, 1);
  assert.equal(result.evidence.review_recommended, false);
  rule.keyword = 'changed';
  assert.equal(result.evidence.matches[0].keyword, 'server sập');
  const boundaryMiss = classifyPriority(
    { ...ticket, title: 'server sậpabc' },
    [{ ...rule, keyword: 'server sập' }]
  );
  assert.equal(boundaryMiss.priority, 'P3');
  assert.equal(boundaryMiss.evidence.source, 'fallback_no_match');
  assert.equal(boundaryMiss.evidence.review_recommended, true);
});

test('Inactive rules and separate fields do not produce false phrase matches', () => {
  const ticket = { title: 'server', description: 'sập', impact: 'department' };
  const rule = { keyword: 'server sập', priority: 'P1', is_active: true };
  assert.equal(classifyPriority(ticket, [rule]).priority, 'P3');
  assert.equal(classifyPriority({ ...ticket, title: 'server sập' }, [{ ...rule, is_active: false }]).priority, 'P3');
  const orgResult = classifyPriority({ ...ticket, impact: 'organization' }, []);
  assert.equal(orgResult.priority, 'P1');
  assert.equal(orgResult.evidence.source, 'organization_impact');
  assert.throws(() => classifyPriority({ ...ticket, impact: 'other' }, []));
});

test('Direct negation does not escalate a keyword but a later real incident still does', () => {
  const rules = [
    { id: 1, keyword: 'mất mạng', priority: 'P1', is_active: true },
    { id: 2, keyword: 'không vào được LMS', priority: 'P1', is_active: true },
    { id: 3, keyword: 'lỗi đăng nhập', priority: 'P2', is_active: true },
  ];
  const classify = title => classifyPriority({ title, description: '', impact: 'individual' }, rules);
  for (const title of ['không bị mất mạng', 'không còn mất mạng', 'chưa mất mạng']) {
    const res = classify(title);
    assert.equal(res.priority, 'P3');
    assert.deepEqual(res.evidence.matches, []);
    assert.equal(res.evidence.source, 'fallback_uncertain');
    assert.equal(res.evidence.review_recommended, true);
    assert.ok(res.evidence.flags.includes('negated_candidate'));
  }
  assert.equal(classify('đã hết lỗi đăng nhập').priority, 'P3');
  assert.equal(classify('không vào được LMS').priority, 'P1');
  assert.equal(classify('không bị mất mạng nhưng server vẫn ổn. Mất mạng lại lúc 9 giờ').priority, 'P1');
  assert.equal(classify('không bị mất mạng nhưng sau đó mất mạng').priority, 'P1');
  const orgNegated = classifyPriority(
    { title: 'không bị mất mạng', description: '', impact: 'organization' },
    rules
  );
  assert.equal(orgNegated.priority, 'P1');
  assert.equal(orgNegated.evidence.source, 'organization_impact');
  assert.equal(orgNegated.evidence.negated_candidates?.[0]?.id, 1);
});

test('Auto-Triage v2 A01–A03: curated alias catalog matches narrowly and flags alias collisions', () => {
  // A01: 'máy chủ bị sập' maps via alias catalog to rule ID 1 ('server sập' -> P1)
  const aliasMatch = classifyPriority(
    { title: 'Máy chủ bị sập tại phòng lab', description: '', impact: 'individual' },
    standardRules
  );
  assert.equal(aliasMatch.priority, 'P1');
  assert.equal(aliasMatch.evidence.source, 'rule_alias');
  assert.equal(aliasMatch.evidence.match_method, 'alias');
  assert.equal(aliasMatch.evidence.match_quality, 0.95);
  assert.deepEqual(aliasMatch.evidence.matched_rule_ids, [1]);
  assert.equal(aliasMatch.evidence.matches[0].alias_used, 'may chu bi sap');

  // A02: 'wi-fi không vào được' without a Wi-Fi rule must NOT over-generalize to 'mất mạng'
  const narrowWifi = classifyPriority(
    { title: 'wi-fi không vào được', description: '', impact: 'individual' },
    standardRules
  );
  assert.equal(narrowWifi.priority, 'P3');
  assert.equal(narrowWifi.evidence.source, 'fallback_no_match');
  assert.equal(narrowWifi.evidence.review_recommended, true);

  // A03: colliding alias across two different priority rules triggers alias_conflict and P3 review
  const conflictingRules = [
    { id: 10, keyword: 'lỗi xác thực hệ thống', priority: 'P1', is_active: true, aliases: ['loi tai khoan'] },
    { id: 11, keyword: 'quên mật khẩu cá nhân', priority: 'P3', is_active: true, aliases: ['loi tai khoan'] },
  ];
  const conflictRes = classifyPriority(
    { title: 'Gặp lỗi tài khoản khi vào cổng', description: '', impact: 'individual' },
    conflictingRules
  );
  assert.equal(conflictRes.priority, 'P3');
  assert.equal(conflictRes.evidence.source, 'fallback_uncertain');
  assert.equal(conflictRes.evidence.review_recommended, true);
  assert.ok(conflictRes.evidence.flags.includes('alias_conflict'));
});

test('Auto-Triage v2 F01–F05: bounded fuzzy matching holds P1, skips short acronyms, applies unique P2–P4, and enforces budgets', () => {
  // F01: 'sever sap' (1 edit in 6-char token 'server') detects fuzzy P1 candidate but holds at P3 with review
  const f01 = classifyPriority(
    { title: 'sever sap khong truy cap duoc', description: '', impact: 'individual' },
    standardRules
  );
  assert.equal(f01.priority, 'P3');
  assert.equal(f01.evidence.source, 'fallback_uncertain');
  assert.equal(f01.evidence.review_recommended, true);
  assert.ok(f01.evidence.flags.includes('fuzzy_p1_held'));
  assert.equal(f01.evidence.fuzzy_candidates?.[0]?.id, 1);

  // F02: short acronym 'lms' typo ('không vào được lmx') does not fuzzy match 3-char acronym
  const f02 = classifyPriority(
    { title: 'không vào được lmx', description: '', impact: 'individual' },
    standardRules
  );
  assert.equal(f02.priority, 'P3');
  assert.equal(f02.evidence.fuzzy_candidates, undefined);

  // F03: unique P2 fuzzy match on token >= 5 chars ('duong' -> 'duonx', 5 chars, 1 edit)
  const p2Rule = [{ id: 20, keyword: 'lỗi đường truyền phòng họp', priority: 'P2', is_active: true }];
  const f03 = classifyPriority(
    { title: 'Báo lỗi đườnx truyền phòng họp tầng 2', description: '', impact: 'individual' },
    p2Rule
  );
  assert.equal(f03.priority, 'P2');
  assert.equal(f03.evidence.source, 'rule_fuzzy');
  assert.equal(f03.evidence.match_method, 'fuzzy');
  assert.ok(f03.evidence.match_quality >= 0.7 && f03.evidence.match_quality <= 0.89);
  assert.equal(f03.evidence.review_recommended, true);

  // F04: ambiguous fuzzy tie across different priorities falls back to P3 with fuzzy_ambiguous
  const tieRules = [
    { id: 30, keyword: 'lỗi đường truyền chính', priority: 'P2', is_active: true },
    { id: 31, keyword: 'lỗi đường truyền nhánh', priority: 'P4', is_active: true },
  ];
  const f04 = classifyPriority(
    { title: 'lỗi đườnx truyền chính và lỗi đườnx truyền nhánh', description: '', impact: 'individual' },
    tieRules
  );
  assert.equal(f04.priority, 'P3');
  assert.equal(f04.evidence.source, 'fallback_uncertain');
  assert.ok(f04.evidence.flags.includes('fuzzy_ambiguous'));

  // F05: exceeding 500 active rules skips fuzzy with fuzzy_skipped_budget while preserving exact matches
  const manyRules = Array.from({ length: 505 }, (_, i) => ({
    id: i + 1,
    keyword: `quy tắc thử nghiệm số ${i + 1}`,
    priority: 'P4',
    is_active: true,
  }));
  const f05NoExact = classifyPriority(
    { title: 'sever sap', description: '', impact: 'individual' },
    manyRules
  );
  assert.equal(f05NoExact.priority, 'P3');
  assert.ok(f05NoExact.evidence.flags.includes('fuzzy_skipped_budget'));
});

test('Auto-Triage v2 G04, P01–P02, R02, D01: contrastive clauses, precedence, legacy levels, and canonical order', () => {
  // G04: 'không chỉ mất mạng mà còn server sập' matches both P1 rules and flags contrastive_clause
  const g04 = classifyPriority(
    { title: 'Không chỉ mất mạng mà còn server sập', description: '', impact: 'individual' },
    standardRules
  );
  assert.equal(g04.priority, 'P1');
  assert.deepEqual(g04.evidence.matched_rule_ids, [1, 2]);
  assert.ok(g04.evidence.flags.includes('contrastive_clause'));

  // P02: Legacy URGENT / NORMAL rule priorities map to P1 / P3
  const p02 = classifyPriority(
    { title: 'Sự cố khẩn', description: '', impact: 'individual' },
    [{ id: 99, keyword: 'sự cố khẩn', priority: 'URGENT', is_active: true }]
  );
  assert.equal(p02.priority, 'P1');

  // R02 & D01: Reversing input rule order produces identical canonical decision and evidence
  const forward = classifyPriority(
    { title: 'Server sập và lỗi nhỏ ở máy in', description: '', impact: 'individual' },
    standardRules
  );
  const reversed = classifyPriority(
    { title: 'Server sập và lỗi nhỏ ở máy in'.normalize('NFD'), description: '', impact: 'individual' },
    [...standardRules].reverse()
  );
  assert.deepEqual(forward, reversed);
  assert.deepEqual(forward.evidence.matched_rule_ids, [1, 5, 6]);
});

test('SLA uses calendar minutes and rejects missing or inconsistent policies', () => {
  const deadlines = calculateDeadlines('2026-11-11T23:55:00Z', { is_active: true, response_minutes: 15, resolution_minutes: 120 });
  assert.equal(deadlines.response_deadline_at.toISOString(), '2026-11-12T00:10:00.000Z');
  assert.equal(deadlines.resolution_deadline_at.toISOString(), '2026-11-12T01:55:00.000Z');
  assert.throws(() => calculateDeadlines(new Date(), null));
  assert.throws(() => calculateDeadlines(new Date(), { is_active: true, response_minutes: 15, resolution_minutes: 10 }));
});

test('Only sequential forward lifecycle transitions are allowed in 3-state mode, and 5-state mode enables PENDING_USER, CLOSED, and REOPEN', () => {
  assert.doesNotThrow(() => assertStatusTransition('OPEN', 'IN_PROGRESS'));
  assert.doesNotThrow(() => assertStatusTransition('IN_PROGRESS', 'RESOLVED'));
  for (const [from, to] of [
    ['OPEN', 'RESOLVED'],
    ['RESOLVED', 'OPEN'],
    ['OPEN', 'OPEN'],
    ['toString', 'OPEN'],
    ['IN_PROGRESS', 'PENDING_USER'],
    ['RESOLVED', 'CLOSED'],
  ]) {
    assert.throws(() => assertStatusTransition(from, to, { fiveStates: false }), {
      code: 'INVALID_TRANSITION',
    });
  }

  for (const [from, to] of [
    ['OPEN', 'IN_PROGRESS'],
    ['IN_PROGRESS', 'PENDING_USER'],
    ['PENDING_USER', 'IN_PROGRESS'],
    ['IN_PROGRESS', 'RESOLVED'],
    ['RESOLVED', 'CLOSED'],
    ['RESOLVED', 'IN_PROGRESS'],
  ]) {
    assert.doesNotThrow(() => assertStatusTransition(from, to, { fiveStates: true }));
  }
  for (const [from, to] of [
    ['CLOSED', 'IN_PROGRESS'],
    ['OPEN', 'CLOSED'],
    ['PENDING_USER', 'RESOLVED'],
  ]) {
    assert.throws(() => assertStatusTransition(from, to, { fiveStates: true }), {
      code: 'INVALID_TRANSITION',
    });
  }
});
