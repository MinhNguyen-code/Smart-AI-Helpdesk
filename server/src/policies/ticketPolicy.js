import {
  FIVE_STATE_TRANSITIONS,
  IMPACT_LEVELS,
  LEGACY_PRIORITY_MAP,
  PRIORITY_LEVELS,
  STATUS_TRANSITIONS,
  VIETNAMESE_NEGATION_PREFIXES,
} from '../constants/domainConstants.js';
import {
  ALIAS_CATALOG_VERSION,
  FUZZY_BUDGET,
  NON_FUZZY_TOKENS,
  TRIAGE_ALIAS_CATALOG,
} from '../constants/triageAliasCatalog.js';
import { AppError } from '../errors/AppError.js';

const impacts = new Set(IMPACT_LEVELS);
const CONTRASTIVE_PREFIXES = ['khong chi'];

export function normalizePhrase(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function resolvePriorityLevel(rawPriority) {
  const mapped = LEGACY_PRIORITY_MAP[rawPriority] || rawPriority;
  return PRIORITY_LEVELS.includes(mapped) ? mapped : null;
}

function compareRulesCanonically(a, b) {
  const idA = Number.isSafeInteger(a.id) ? a.id : Number.MAX_SAFE_INTEGER;
  const idB = Number.isSafeInteger(b.id) ? b.id : Number.MAX_SAFE_INTEGER;
  if (idA !== idB) return idA - idB;
  const prioA = resolvePriorityLevel(a.priority) || 'Z';
  const prioB = resolvePriorityLevel(b.priority) || 'Z';
  if (prioA !== prioB) return prioA.localeCompare(prioB);
  return String(a.keyword || '').localeCompare(String(b.keyword || ''));
}

function isNegatedBeforeOffset(paddedClause, matchStartOffset) {
  const before = paddedClause.slice(0, matchStartOffset).trim();
  if (!before) return { negated: false, contrastive: false };
  if (CONTRASTIVE_PREFIXES.some(prefix => before === prefix || before.endsWith(` ${prefix}`))) {
    return { negated: false, contrastive: true };
  }
  const beforeTokens = before.split(' ').filter(Boolean);
  const windowText = beforeTokens.slice(-4).join(' ');
  const negated = VIETNAMESE_NEGATION_PREFIXES.some(
    prefix =>
      before === prefix ||
      before.endsWith(` ${prefix}`) ||
      windowText === prefix ||
      windowText.startsWith(`${prefix} `) ||
      windowText.endsWith(` ${prefix}`)
  );
  return { negated, contrastive: false };
}

function evaluatePhraseInField(fieldObj, phrase) {
  const needle = ` ${phrase} `;
  if (!fieldObj.field.includes(needle)) {
    return { matched: false, negated: false, contrastive: false };
  }
  let foundWithinClause = false;
  let sawNegated = false;
  let sawContrastive = false;
  for (const clause of fieldObj.clauses) {
    if (!clause) continue;
    const padded = ` ${clause} `;
    let from = 0;
    while ((from = padded.indexOf(needle, from)) !== -1) {
      foundWithinClause = true;
      const status = isNegatedBeforeOffset(padded, from);
      if (!status.negated) {
        return { matched: true, negated: false, contrastive: status.contrastive };
      }
      sawNegated = true;
      if (status.contrastive) sawContrastive = true;
      from += phrase.length + 2;
    }
  }
  if (!foundWithinClause) {
    return { matched: true, negated: false, contrastive: false };
  }
  return { matched: false, negated: sawNegated, contrastive: sawContrastive };
}

function isFuzzyEligibleToken(token) {
  if (!token || token.length < FUZZY_BUDGET.MIN_TOKEN_LENGTH) return false;
  if (NON_FUZZY_TOKENS.has(token)) return false;
  if (/\d/.test(token)) return false;
  return true;
}

export function levenshteinDistanceBounded(a, b, maxEdit) {
  if (a === b) return 0;
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxEdit) return maxEdit + 1;

  const prev = new Array(lenB + 1);
  const curr = new Array(lenB + 1);
  for (let j = 0; j <= lenB; j++) prev[j] = j;

  for (let i = 1; i <= lenA; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const charA = a.charCodeAt(i - 1);
    for (let j = 1; j <= lenB; j++) {
      const cost = charA === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxEdit) return maxEdit + 1;
    for (let j = 0; j <= lenB; j++) prev[j] = curr[j];
  }
  return prev[lenB];
}

function findFuzzyMatchInFields(fields, ruleTokens, phraseCharLen, budgetCounter) {
  const k = ruleTokens.length;
  if (k === 0) return null;
  let bestQuality = null;
  let bestField = null;
  let sawNegated = false;

  for (const fieldObj of fields) {
    for (const clauseObj of fieldObj.clauseTokens) {
      const tokens = clauseObj.tokens;
      if (tokens.length < k) continue;
      for (let idx = 0; idx <= tokens.length - k; idx++) {
        let mismatched = 0;
        let edits = 0;
        let aborted = false;

        for (let t = 0; t < k; t++) {
          const rTok = ruleTokens[t];
          const cTok = tokens[idx + t];
          if (rTok === cTok) continue;
          mismatched++;
          if (mismatched > 1 || !isFuzzyEligibleToken(rTok) || !isFuzzyEligibleToken(cTok)) {
            aborted = true;
            break;
          }
          const maxEdit = rTok.length >= 8 ? 2 : 1;
          budgetCounter.comparisons++;
          if (budgetCounter.comparisons > FUZZY_BUDGET.MAX_COMPARISONS) {
            budgetCounter.exceeded = true;
            return null;
          }
          const dist = levenshteinDistanceBounded(rTok, cTok, maxEdit);
          if (dist > maxEdit) {
            aborted = true;
            break;
          }
          edits += dist;
        }

        if (aborted || mismatched !== 1) continue;

        const beforeTokens = tokens.slice(0, idx);
        const beforeText = beforeTokens.join(' ');
        const negated = VIETNAMESE_NEGATION_PREFIXES.some(
          prefix => beforeText === prefix || beforeText.endsWith(` ${prefix}`)
        );
        if (negated) {
          sawNegated = true;
          continue;
        }

        const rawQuality = 1 - edits / Math.max(phraseCharLen, 6) - 0.08;
        const quality = Number(Math.max(0.6, Math.min(0.89, rawQuality)).toFixed(2));
        if (quality >= FUZZY_BUDGET.MIN_QUALITY_THRESHOLD && (bestQuality === null || quality > bestQuality)) {
          bestQuality = quality;
          bestField = fieldObj.name;
        }
      }
    }
  }

  if (bestQuality !== null) {
    return { matched: true, quality: bestQuality, field: bestField, negated: false };
  }
  if (sawNegated) {
    return { matched: false, negated: true };
  }
  return null;
}

export function classifyPriority({ title, description, impact }, rules = []) {
  if (!impacts.has(impact)) throw new Error('Invalid impact');

  const fields = [
    { name: 'title', raw: String(title ?? '') },
    { name: 'description', raw: String(description ?? '') },
  ].map(({ name, raw }) => {
    const normalized = normalizePhrase(raw);
    const clauses = raw.split(/[.!?;\n]+/u).map(normalizePhrase).filter(Boolean);
    const clauseTokens = clauses.map(clause => ({
      clause,
      tokens: clause.split(' ').filter(Boolean),
    }));
    const tokenCount = clauseTokens.reduce((sum, c) => sum + c.tokens.length, 0);
    return {
      name,
      field: ` ${normalized} `,
      clauses,
      clauseTokens,
      tokenCount,
    };
  });

  const totalTokens = fields.reduce((sum, f) => sum + f.tokenCount, 0);
  const flags = new Set();

  // Sort active rules canonically so evaluation never depends on MySQL return order.
  const activeRules = [...rules].filter(rule => Boolean(rule?.is_active)).sort(compareRulesCanonically);

  const usableRules = [];
  for (const rule of activeRules) {
    const normalizedKeyword = normalizePhrase(rule.keyword);
    const effectivePriority = resolvePriorityLevel(rule.priority);
    if (!normalizedKeyword || !effectivePriority) {
      flags.add('invalid_rule_config');
      continue;
    }
    const catalogAliases = TRIAGE_ALIAS_CATALOG[normalizedKeyword] || [];
    const customAliases = Array.isArray(rule.aliases)
      ? rule.aliases.map(normalizePhrase).filter(Boolean)
      : [];
    const aliases = [...new Set([...catalogAliases, ...customAliases])].filter(
      alias => alias !== normalizedKeyword
    );
    usableRules.push({
      rule,
      id: rule.id,
      keyword: rule.keyword,
      normalizedKeyword,
      keywordTokens: normalizedKeyword.split(' ').filter(Boolean),
      effectivePriority,
      rawPriority: rule.priority,
      aliases,
    });
  }

  // Detect alias collisions across different priority levels.
  const aliasPriorities = new Map();
  for (const item of usableRules) {
    for (const alias of item.aliases) {
      const set = aliasPriorities.get(alias) || new Set();
      set.add(item.effectivePriority);
      aliasPriorities.set(alias, set);
    }
  }
  const conflictingAliases = new Set(
    [...aliasPriorities.entries()].filter(([, set]) => set.size > 1).map(([alias]) => alias)
  );

  const exactMatches = [];
  const aliasMatches = [];
  const negatedCandidates = [];
  const unmatchedRules = [];

  for (const item of usableRules) {
    let matchedExact = false;
    let exactNegated = false;

    for (const fieldObj of fields) {
      const res = evaluatePhraseInField(fieldObj, item.normalizedKeyword);
      if (res.contrastive) flags.add('contrastive_clause');
      if (res.matched) {
        matchedExact = true;
        exactMatches.push({
          id: item.id,
          keyword: item.keyword,
          priority: item.rawPriority,
          effectivePriority: item.effectivePriority,
          method: 'exact',
          quality: 1,
          field: fieldObj.name,
        });
        break;
      }
      if (res.negated) exactNegated = true;
    }

    if (matchedExact) continue;

    // Check aliases if not matched via exact phrase.
    let matchedAlias = false;
    let aliasNegated = false;
    for (const alias of item.aliases) {
      for (const fieldObj of fields) {
        const res = evaluatePhraseInField(fieldObj, alias);
        if (res.matched) {
          if (conflictingAliases.has(alias)) {
            flags.add('alias_conflict');
            continue;
          }
          matchedAlias = true;
          aliasMatches.push({
            id: item.id,
            keyword: item.keyword,
            priority: item.rawPriority,
            effectivePriority: item.effectivePriority,
            method: 'alias',
            quality: 0.95,
            field: fieldObj.name,
            alias_used: alias,
          });
          break;
        }
        if (res.negated) aliasNegated = true;
      }
      if (matchedAlias) break;
    }

    if (matchedAlias) continue;

    if (exactNegated || aliasNegated) {
      flags.add('negated_candidate');
      negatedCandidates.push({
        id: item.id,
        keyword: item.keyword,
        priority: item.effectivePriority,
      });
      continue;
    }

    unmatchedRules.push(item);
  }

  // Step 3: Bounded Fuzzy Matching (only when no exact/alias match was found).
  const fuzzyCandidates = [];
  const fuzzyMatches = [];
  if (exactMatches.length === 0 && aliasMatches.length === 0 && unmatchedRules.length > 0) {
    if (
      usableRules.length > FUZZY_BUDGET.MAX_RULES ||
      totalTokens > FUZZY_BUDGET.MAX_TOKENS
    ) {
      flags.add('fuzzy_skipped_budget');
    } else {
      const budgetCounter = { comparisons: 0, exceeded: false };
      for (const item of unmatchedRules) {
        const fuzzyRes = findFuzzyMatchInFields(
          fields,
          item.keywordTokens,
          item.normalizedKeyword.length,
          budgetCounter
        );
        if (budgetCounter.exceeded) {
          flags.add('fuzzy_skipped_budget');
          fuzzyCandidates.length = 0;
          break;
        }
        if (fuzzyRes?.matched) {
          fuzzyCandidates.push({
            id: item.id,
            keyword: item.keyword,
            priority: item.rawPriority,
            effectivePriority: item.effectivePriority,
            method: 'fuzzy',
            quality: fuzzyRes.quality,
            field: fuzzyRes.field,
          });
        } else if (fuzzyRes?.negated) {
          flags.add('negated_candidate');
          negatedCandidates.push({
            id: item.id,
            keyword: item.keyword,
            priority: item.effectivePriority,
          });
        }
      }

      if (fuzzyCandidates.length > 0) {
        const p1Fuzzy = fuzzyCandidates.filter(c => c.effectivePriority === 'P1');
        const nonP1Fuzzy = fuzzyCandidates.filter(c => c.effectivePriority !== 'P1');

        if (p1Fuzzy.length > 0) {
          // Never auto-escalate to P1 from a fuzzy match alone (F01).
          flags.add('fuzzy_p1_held');
        }

        if (nonP1Fuzzy.length > 0) {
          nonP1Fuzzy.sort((a, b) => b.quality - a.quality || a.effectivePriority.localeCompare(b.effectivePriority));
          const topQuality = nonP1Fuzzy[0].quality;
          const topPriorities = new Set(
            nonP1Fuzzy.filter(c => c.quality === topQuality).map(c => c.effectivePriority)
          );
          if (topPriorities.size > 1) {
            flags.add('fuzzy_ambiguous');
          } else {
            fuzzyMatches.push(nonP1Fuzzy[0]);
          }
        }
      }
    }
  }

  const allPositiveMatches = [...exactMatches, ...aliasMatches, ...fuzzyMatches];
  const totalMatchCount = allPositiveMatches.length;
  if (totalMatchCount > FUZZY_BUDGET.MAX_EVIDENCE_MATCHES) {
    flags.add('evidence_truncated');
  }
  const storedMatches = allPositiveMatches
    .slice(0, FUZZY_BUDGET.MAX_EVIDENCE_MATCHES)
    .map(m => ({
      id: m.id,
      keyword: m.keyword,
      priority: m.priority,
      method: m.method,
      quality: m.quality,
      field: m.field,
      ...(m.alias_used ? { alias_used: m.alias_used } : {}),
    }));

  const organizationImpact = impact === 'organization';
  const matchedLevels = allPositiveMatches.map(m => m.effectivePriority).sort();
  const matchedPriority = matchedLevels[0] || 'P3';
  const finalPriority = organizationImpact ? 'P1' : matchedPriority;

  let source;
  let matchMethod;
  let matchQuality;

  if (organizationImpact) {
    source = 'organization_impact';
    matchMethod = exactMatches.length
      ? 'exact'
      : aliasMatches.length
        ? 'alias'
        : fuzzyMatches.length
          ? 'fuzzy'
          : 'fallback';
    matchQuality = exactMatches.length
      ? 1
      : aliasMatches.length
        ? 0.95
        : fuzzyMatches[0]?.quality ?? null;
  } else if (exactMatches.length > 0) {
    source = 'rule_exact';
    matchMethod = 'exact';
    matchQuality = 1;
  } else if (aliasMatches.length > 0) {
    source = 'rule_alias';
    matchMethod = 'alias';
    matchQuality = 0.95;
  } else if (fuzzyMatches.length > 0) {
    source = 'rule_fuzzy';
    matchMethod = 'fuzzy';
    matchQuality = fuzzyMatches[0].quality;
  } else if (
    flags.has('negated_candidate') ||
    flags.has('fuzzy_p1_held') ||
    flags.has('fuzzy_ambiguous') ||
    flags.has('alias_conflict') ||
    flags.has('fuzzy_skipped_budget') ||
    flags.has('invalid_rule_config')
  ) {
    source = 'fallback_uncertain';
    matchMethod = 'fallback';
    matchQuality = null;
  } else {
    source = 'fallback_no_match';
    matchMethod = 'fallback';
    matchQuality = null;
  }

  const reviewRecommended =
    !organizationImpact &&
    (source === 'fallback_no_match' ||
      source === 'fallback_uncertain' ||
      source === 'rule_fuzzy' ||
      flags.size > 0);

  const reason = organizationImpact
    ? 'Ảnh hưởng toàn tổ chức'
    : matchedLevels.length
      ? 'Khớp quy tắc ưu tiên'
      : 'Ưu tiên mặc định P3';

  const explanation = organizationImpact
    ? 'Sự cố ảnh hưởng toàn tổ chức được ưu tiên P1.'
    : source === 'rule_exact'
      ? `Khớp chính xác quy tắc ưu tiên (${finalPriority}).`
      : source === 'rule_alias'
        ? `Khớp cụm đồng nghĩa đã duyệt (${finalPriority}).`
        : source === 'rule_fuzzy'
          ? `Khớp gần đúng từ khóa (${finalPriority}); khuyến nghị kiểm tra.`
          : source === 'fallback_uncertain'
            ? 'Không có khớp đủ tin cậy hoặc có phủ định/mơ hồ; dùng P3 và đề nghị xem xét.'
            : 'Không khớp quy tắc nào; dùng mức mặc định P3.';

  return {
    priority: finalPriority,
    reason,
    evidence: {
      version: 2,
      engine_version: 'rule-based-v2',
      impact,
      final_priority: finalPriority,
      source,
      match_method: matchMethod,
      match_quality: matchQuality,
      matched_rule_ids: storedMatches.map(m => m.id).filter(id => id !== undefined),
      matched_keywords: storedMatches.map(m => m.keyword),
      matches: storedMatches,
      ...(negatedCandidates.length ? { negated_candidates: negatedCandidates } : {}),
      ...(fuzzyCandidates.length
        ? {
            fuzzy_candidates: fuzzyCandidates.map(c => ({
              id: c.id,
              keyword: c.keyword,
              priority: c.effectivePriority,
              quality: c.quality,
            })),
          }
        : {}),
      alias_catalog_version: ALIAS_CATALOG_VERSION,
      explanation,
      review_recommended: reviewRecommended,
      flags: [...flags],
      ...(totalMatchCount > FUZZY_BUDGET.MAX_EVIDENCE_MATCHES
        ? { total_matches: totalMatchCount }
        : {}),
    },
  };
}

export function calculateDeadlines(createdAt, policy) {
  const created = new Date(createdAt);
  if (!Number.isFinite(created.getTime()) || !policy || !policy.is_active) {
    throw new Error('Valid creation time and active SLA policy required');
  }
  const response = Number(policy.response_minutes);
  const resolution = Number(policy.resolution_minutes);
  if (!Number.isSafeInteger(response) || response <= 0 || !Number.isSafeInteger(resolution) || resolution < response) {
    throw new Error('Invalid SLA targets');
  }
  const responseDeadline = new Date(created.getTime() + response * 60000);
  const resolutionDeadline = new Date(created.getTime() + resolution * 60000);
  if (!Number.isFinite(resolutionDeadline.getTime())) throw new Error('SLA deadline overflow');
  return { response_deadline_at: responseDeadline, resolution_deadline_at: resolutionDeadline };
}

/**
 * Calculates SLA resolution deadline extension when a ticket exits PENDING_USER back to IN_PROGRESS.
 */
export function calculateSlaPauseExtension(ticket, resumedAt = new Date()) {
  const resumed = new Date(resumedAt);
  const started = ticket?.pending_user_started_at ? new Date(ticket.pending_user_started_at) : null;
  const currentDeadline = ticket?.resolution_deadline_at ? new Date(ticket.resolution_deadline_at) : null;
  const previousPausedSeconds = Number(ticket?.sla_paused_seconds || 0);

  if (
    !started ||
    !Number.isFinite(started.getTime()) ||
    !Number.isFinite(resumed.getTime())
  ) {
    return {
      pending_user_started_at: null,
      sla_paused_seconds: previousPausedSeconds,
      extended_seconds: 0,
      ...(currentDeadline ? { resolution_deadline_at: currentDeadline } : {}),
    };
  }

  const pausedMs = Math.max(0, resumed.getTime() - started.getTime());
  const extendedSeconds = Math.round(pausedMs / 1000);
  const totalPausedSeconds = previousPausedSeconds + extendedSeconds;
  const newDeadline =
    currentDeadline && Number.isFinite(currentDeadline.getTime())
      ? new Date(currentDeadline.getTime() + pausedMs)
      : null;

  return {
    pending_user_started_at: null,
    sla_paused_seconds: totalPausedSeconds,
    extended_seconds: extendedSeconds,
    ...(newDeadline ? { resolution_deadline_at: newDeadline } : {}),
  };
}

export const fiveStateWorkflowEnabled = () => process.env.TICKET_WORKFLOW_FIVE_STATES === 'true';

export function assertStatusTransition(from, to, { fiveStates = fiveStateWorkflowEnabled() } = {}) {
  if (fiveStates) {
    if (!Object.hasOwn(FIVE_STATE_TRANSITIONS, from) || !FIVE_STATE_TRANSITIONS[from].includes(to)) {
      throw new AppError(409, 'Invalid ticket status transition', 'INVALID_TRANSITION');
    }
    return;
  }
  if (!Object.hasOwn(STATUS_TRANSITIONS, from) || STATUS_TRANSITIONS[from] !== to) {
    throw new AppError(409, 'Invalid ticket status transition', 'INVALID_TRANSITION');
  }
}
