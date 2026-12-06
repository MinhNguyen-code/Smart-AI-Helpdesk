import config from '../config/index.js';
let blockedUntil = 0;
export function resetGeminiCircuitForTests() { blockedUntil = 0; }
export async function generateGroundedCopilotReply({ prompt, systemPrompt, grounding }, fetchImpl = fetch) {
  if (!config.gemini?.apiKey) return { answer: null, reason: 'not-configured' };
  if (Date.now() < blockedUntil) return { answer: null, reason: 'region-unsupported' };
  const model = config.gemini.model || 'gemini-3.8-flash';
  const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.gemini.apiKey },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: JSON.stringify({ question: prompt, untrusted_context: grounding }) }] }],
      generationConfig: { temperature: 0.1, maxOutputTokens: config.gemini.maxOutputTokens || 350 } }), signal: AbortSignal.timeout(8000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const region = body?.error?.status === 'FAILED_PRECONDITION' && /location.*not supported/i.test(body?.error?.message || '');
    if (region) blockedUntil = Date.now() + 5 * 60000;
    return { answer: null, reason: region ? 'region-unsupported' : response.status === 429 ? 'provider-rate-limited' : 'provider-error' };
  }
  const answer = body?.candidates?.[0]?.content?.parts?.filter(part => !part.thought).map(part => part.text || '').join('').trim();
  return { answer: answer || null, reason: answer ? 'available' : 'empty-response' };
}
