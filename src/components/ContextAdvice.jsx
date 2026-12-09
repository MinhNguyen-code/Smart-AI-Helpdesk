import { useState } from 'react';

export default function ContextAdvice({ title, consent, fallback, request, payload }) {
  const [result, setResult] = useState(null);
  const [pending, setPending] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  async function ask() {
    setPending(true);
    setUnavailable(false);
    try {
      const answer = await request('/copilot/ask', 'POST', { ...payload, locale: 'vi', use_ai: true });
      const generated = /^gemini-grounded(?:-cached)?$/.test(answer?.ai_source || '') && answer.ai_answer;
      setResult(generated || null);
      setUnavailable(!generated);
    } catch {
      setUnavailable(true);
    } finally {
      setPending(false);
    }
  }

  return <details className="core-disclosure contextual-advice">
    <summary>{title}</summary>
    {fallback}
    {request && <><p className="muted">{consent}</p>
      <button className="button secondary" type="button" onClick={ask} disabled={pending}>{pending ? 'Đang phân tích…' : result || unavailable ? 'Thử phân tích lại với Gemini' : 'Đồng ý phân tích với Gemini'}</button>
    </>}
    {pending && <p role="status">Đang chờ kết quả từ Gemini.</p>}
    {unavailable && <p role="status">Gemini chưa trả về gợi ý. Bạn vẫn có thể sử dụng hướng dẫn của Helpdesk.</p>}
    {result && <div className="contextual-result" aria-live="polite"><strong>Đề xuất từ Gemini · cần kiểm tra</strong><p className="work-preserve">{result}</p></div>}
  </details>;
}
