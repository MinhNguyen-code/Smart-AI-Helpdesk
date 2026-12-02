import { generateGroundedCopilotReply } from '../integrations/geminiClient.js';
import { simulateTicketTriage } from './triageSimulatorService.js';

const AI_QUOTA_WINDOW_MS = 10 * 60 * 1000;
const AI_QUOTA_MAX_PER_USER = 15;
const CACHE_TTL_MS = 5 * 60 * 1000;

const userQuotaMap = new Map();
const responseCache = new Map();

function consumeUserAiQuota(userId, now = Date.now()) {
  const key = String(userId || 'anon');
  const entry = userQuotaMap.get(key);
  if (!entry || now - entry.windowStart >= AI_QUOTA_WINDOW_MS) {
    userQuotaMap.set(key, { windowStart: now, count: 1 });
    return true;
  }
  if (entry.count >= AI_QUOTA_MAX_PER_USER) {
    return false;
  }
  entry.count += 1;
  return true;
}

export function resetCopilotGuardsForTests() {
  userQuotaMap.clear();
  responseCache.clear();
}

export async function askGroundedCopilot(user, { prompt }, { geminiClient = generateGroundedCopilotReply } = {}) {
  const triageResult = await simulateTicketTriage(user, {
    title: prompt.slice(0, 120),
    description: prompt,
    impact: 'individual',
    category_id: null,
  });

  const normalizedKey = prompt.toLowerCase();
  const cached = responseCache.get(normalizedKey);
  if (cached && Date.now() - cached.createdAt < CACHE_TTL_MS) {
    return {
      ...triageResult,
      ai_answer: cached.answer,
      ai_source: `${cached.source}-cached`,
    };
  }

  const withinQuota = consumeUserAiQuota(user?.id);
  if (!withinQuota) {
    return {
      ...triageResult,
      ai_answer: null,
      ai_source: 'quota-fallback-rule-based',
    };
  }

  try {
    const aiResult = await geminiClient({
      prompt,
      triageSummary: {
        priority: triageResult.priority,
        unit_name: triageResult.routing_preview?.assigned_unit_name || triageResult.copilot_advice?.primary_unit_name,
        first_aid: triageResult.copilot_advice?.first_aid_steps || [],
      },
    });
    if (aiResult?.answer) {
      responseCache.set(normalizedKey, {
        answer: aiResult.answer,
        source: aiResult.source || 'gemini-grounded',
        createdAt: Date.now(),
      });
    }
    return {
      ...triageResult,
      ai_answer: aiResult?.answer || null,
      ai_source: aiResult?.source || 'rule-based',
    };
  } catch {
    return {
      ...triageResult,
      ai_answer: null,
      ai_source: 'rule-based-fallback',
    };
  }
}
