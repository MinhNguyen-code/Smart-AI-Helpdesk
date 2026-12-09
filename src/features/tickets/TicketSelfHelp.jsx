import { useState } from 'react';
import { diagnosticActions, suggestDiagnosticScenarios } from '../../../shared/selfHelpRecipes';

const generalSteps = [
  'Ghi lại thao tác gây lỗi và thông báo trên màn hình. Che thông tin riêng nếu chụp ảnh.',
  'Lưu công việc, sau đó thử lại thao tác bị lỗi nếu an toàn. Ghi rõ lỗi còn xuất hiện hay không.',
];

function localSteps(title, description) {
  const [first, second] = suggestDiagnosticScenarios(`${title} ${description}`);
  if (!first || (second?.score === first.score && second.category !== first.category)) return generalSteps;
  return diagnosticActions(first.category, 'general', { steps: generalSteps }, first.answers)
    .actions.slice(0, 3).map(action => action.instruction);
}

export default function TicketSelfHelp({ title, description, request, children }) {
  const [result, setResult] = useState(null);
  const [pendingTitle, setPendingTitle] = useState(null);

  async function askGemini() {
    if (pendingTitle) return;
    setPendingTitle(title);
    setResult(null);
    try {
      const data = await request('/copilot/ask', 'POST', { prompt: `Sự cố IT: ${title}`.slice(0, 500), locale: 'vi', use_ai: true });
      setResult({ title, data });
    } catch {
      setResult({ title, data: null });
    } finally {
      setPendingTitle(null);
    }
  }

  const steps = localSteps(title, description);
  const data = result?.title === title ? result.data : null;
  const sources = (data?.sources || []).filter(source => source.kind === 'KNOWLEDGE' && /^\/guides\?article=\d+$/.test(source.href || '')).slice(0, 3);
  const geminiAnswer = /^gemini-grounded(?:-cached)?$/.test(data?.ai_source || '') && data?.ai_answer;

  return (
    <section className="panel ticket-self-help" aria-labelledby="ticket-self-help-title">
      <h2 id="ticket-self-help-title">Gợi ý khắc phục</h2>
      <p className="muted">Thử các bước phù hợp hoặc gửi yêu cầu ngay nếu bạn cần IT hỗ trợ.</p>
      <ol>{steps.map(step => <li key={step}>{step}</li>)}</ol>
      {children}
      <details className="core-disclosure">
        <summary>Gợi ý thêm với Gemini</summary>
        <p className="muted" id="ticket-gemini-help">Chỉ chia sẻ tiêu đề hiện tại với Gemini. Mô tả và ảnh dùng trong hồ sơ hỗ trợ.</p>
        <button type="button" className="button secondary" aria-describedby="ticket-gemini-help" disabled={Boolean(pendingTitle)} onClick={askGemini}>Đồng ý gửi tiêu đề tới Gemini</button>
        {pendingTitle && <p role="status">Đang chờ Gemini. Bạn vẫn có thể gửi yêu cầu.</p>}
        {geminiAnswer && <section aria-label="Gợi ý từ Gemini" aria-live="polite"><h3>Gợi ý từ Gemini</h3><p className="work-preserve">{geminiAnswer}</p></section>}
        {result?.title === title && !geminiAnswer && <p role="status">Gemini chưa trả về gợi ý. Hướng dẫn của Helpdesk vẫn có sẵn.</p>}
        {sources.length > 0 && <ul>{sources.map(source => <li key={source.href}><a href={source.href} target="_blank" rel="noopener noreferrer">{source.label}</a></li>)}</ul>}
      </details>
    </section>
  );
}
