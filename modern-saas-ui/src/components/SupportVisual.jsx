import { Clock3, Sparkles } from 'lucide-react';

export default function SupportVisual() {
  return (
    <div className="saas-preview-card scene-static" role="img" aria-label="Minh họa cơ chế tự động phân loại ưu tiên và SLA">
      <div className="saas-preview-head">
        <span><Sparkles size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />Rule-Based Auto-Triage</span>
        <span className="saas-live-dot">Minh họa SLA</span>
      </div>
      <div className="saas-preview-ticket">
        <div className="saas-preview-meta">
          <span style={{ fontFamily: 'var(--font-mono)' }}>#INC-1024</span>
          <span className="badge P1">P1 · Khẩn cấp</span>
          <span className="sla urgent" style={{ marginLeft: 'auto' }}><Clock3 size={12} /> Còn 14 phút</span>
        </div>
        <strong>Server sập, không vào được hệ thống LMS</strong>
        <div className="saas-preview-meta">
          <span>Khớp quy tắc: <code className="keyword-code">server sập</code></span>
          <span>·</span>
          <span>Ảnh hưởng: Toàn tổ chức</span>
        </div>
      </div>
    </div>
  );
}
