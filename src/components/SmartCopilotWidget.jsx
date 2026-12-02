import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock3,
  GitBranch,
  Send,
  ShieldAlert,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { priorities } from '../features/previewData';

export const COPILOT_PRESETS = [
  'Phòng lab mất Wi-Fi và máy in không nhận lệnh',
  'Không đăng nhập được hệ thống LMS',
  'Server quản lý điểm bị sập toàn trường',
];

const UNIT_CATALOG = [
  {
    unit_id: 1,
    unit_code: 'NETWORK',
    unit_name: 'IT Mạng',
    keywords: ['wifi', 'wi-fi', 'mất mạng', 'mat mang', 'router', 'switch', 'mạng lan', 'server', 'sập'],
    first_aid: [
      'Kiểm tra đèn tín hiệu trên modem/switch hoặc thử ngắt và kết nối lại Wi-Fi (Forget & Reconnect).',
      'Kiểm tra đầu cáp mạng RJ45 tại máy trạm hoặc thử kết nối sang thiết bị khác cùng phòng để khoanh vùng.',
      'Ghi nhận rõ số phòng, tầng và mã lỗi HTTP (502/503) để nhóm IT Mạng kiểm tra hạ tầng.',
    ],
  },
  {
    unit_id: 2,
    unit_code: 'APPLICATION_LMS',
    unit_name: 'Ứng dụng / LMS',
    keywords: ['lms', 'phần mềm', 'phan mem', 'học liệu', 'quản lý điểm'],
    first_aid: [
      'Thử mở hệ thống LMS bằng cửa sổ ẩn danh (Incognito) hoặc xóa bộ nhớ đệm (Cache & Cookies) trình duyệt.',
      'Kiểm tra kết nối Internet và chụp lại màn hình thông báo lỗi hoặc mã lỗi HTTP hiển thị.',
      'Cung cấp mã lớp học phần, tài khoản và thời điểm gặp lỗi để đội Ứng dụng / LMS tra cứu nhật ký hệ thống.',
    ],
  },
  {
    unit_id: 3,
    unit_code: 'HARDWARE_ONSITE',
    unit_name: 'Phần cứng / Tại chỗ',
    keywords: ['máy in', 'may in', 'bàn phím', 'ban phim', 'màn hình', 'man hinh', 'máy chiếu'],
    first_aid: [
      'Kiểm tra nguồn điện, dây cáp USB/LAN của máy in hoặc thiết bị ngoại vi và khởi động lại thiết bị.',
      'Kiểm tra khay giấy, đèn cảnh báo kẹt giấy hoặc tình trạng mực in trên màn hình điều khiển máy in.',
      'Giữ nguyên hiện trạng thiết bị và ghi rõ vị trí phòng để kỹ thuật viên Phần cứng / Tại chỗ đến hỗ trợ.',
    ],
  },
  {
    unit_id: 4,
    unit_code: 'ACCOUNT_ACCESS',
    unit_name: 'Tài khoản / Quyền truy cập',
    keywords: ['mật khẩu', 'mat khau', 'tài khoản', 'tai khoan', 'quyền truy cập', 'đăng nhập', 'dang nhap', 'email'],
    first_aid: [
      'Kiểm tra phím Caps Lock và chế độ gõ tiếng Việt (Unikey) khi nhập mật khẩu hoặc tài khoản SSO.',
      'Thử sử dụng chức năng Quên mật khẩu (Self-Service Reset) nếu tài khoản đã liên kết email khôi phục.',
      'Ghi rõ mã cán bộ/sinh viên và phân hệ cần cấp quyền để bộ phận Tài khoản / Quyền truy cập xác minh.',
    ],
  },
];

const SLA_BY_PRIORITY = {
  P1: { response_minutes: 15, resolution_minutes: 120 },
  P2: { response_minutes: 30, resolution_minutes: 240 },
  P3: { response_minutes: 60, resolution_minutes: 480 },
  P4: { response_minutes: 120, resolution_minutes: 1440 },
};

async function simulateViaApi(payload) {
  const body = JSON.stringify({ prompt: payload.description || payload.title || '' });
  try {
    return await apiClient('/copilot/ask', {
      method: 'POST',
      body,
    });
  } catch (error) {
    if (error?.status === 403 || error?.code === 'CSRF_REJECTED') {
      const csrf = await apiClient('/auth/csrf');
      if (csrf?.csrfToken) {
        return await apiClient('/copilot/ask', {
          method: 'POST',
          headers: { 'X-CSRF-Token': csrf.csrfToken },
          body,
        });
      }
    }
    throw error;
  }
}

export function buildDeterministicSimulation(text = '') {
  const lower = String(text || '').toLowerCase();
  const clauses = String(text || '')
    .split(/[.!?;,\n]+|\s+(?:và|nhưng|mà)\s+/iu)
    .map(part => part.trim())
    .filter(Boolean);

  const matchedUnits = [];
  const allMatchedKeywords = [];

  for (const unit of UNIT_CATALOG) {
    const unitKeywords = [];
    const unitClauses = [];
    for (const kw of unit.keywords) {
      if (lower.includes(kw)) {
        unitKeywords.push(kw);
        if (!allMatchedKeywords.includes(kw)) {
          allMatchedKeywords.push(kw);
        }
        for (const clause of clauses) {
          if (clause.toLowerCase().includes(kw) && !unitClauses.includes(clause)) {
            unitClauses.push(clause);
          }
        }
      }
    }
    if (unitKeywords.length > 0) {
      const summaryClause = unitClauses[0] || text.trim();
      matchedUnits.push({
        unit_id: unit.unit_id,
        unit_code: unit.unit_code,
        unit_name: unit.unit_name,
        matched_keywords: unitKeywords,
        title: `[${unit.unit_name}] Xử lý: ${summaryClause}`.slice(0, 150),
        description: `Phân rã tự động theo từ khóa (${unitKeywords.join(', ')})`,
        first_aid: unit.first_aid,
      });
    }
  }

  const isCritical =
    lower.includes('sập') ||
    lower.includes('toàn trường') ||
    lower.includes('server') ||
    lower.includes('503') ||
    lower.includes('khẩn cấp');
  const isHigh =
    !isCritical &&
    (lower.includes('phòng lab') ||
      lower.includes('mất mạng') ||
      lower.includes('wi-fi') ||
      lower.includes('wifi') ||
      lower.includes('lms') ||
      matchedUnits.length >= 2);

  const priority = isCritical ? 'P1' : isHigh ? 'P2' : 'P3';
  const sla = SLA_BY_PRIORITY[priority] || SLA_BY_PRIORITY.P3;
  const primaryUnit = matchedUnits[0] || UNIT_CATALOG[0];

  let firstAidSteps = primaryUnit.first_aid;
  if (matchedUnits.length >= 2) {
    firstAidSteps = [
      matchedUnits[0].first_aid[0],
      matchedUnits[1].first_aid[0],
      matchedUnits[0].first_aid[2],
    ];
  }

  const proposedSubtasks = matchedUnits.map(u => ({
    unit_id: u.unit_id,
    unit_code: u.unit_code,
    unit_name: u.unit_name,
    matched_keywords: u.matched_keywords,
    title: u.title,
    description: u.description,
  }));

  return {
    priority,
    priority_reason:
      allMatchedKeywords.length > 0
        ? `Khớp từ khóa: ${allMatchedKeywords.join(', ')}`
        : `Phân loại tiêu chuẩn ${priority}`,
    priority_evidence: {
      matched_keywords: allMatchedKeywords.length > 0 ? allMatchedKeywords : ['hỗ trợ kỹ thuật'],
    },
    sla_preview: {
      policy_active: true,
      response_minutes: sla.response_minutes,
      resolution_minutes: sla.resolution_minutes,
    },
    routing_preview: {
      enabled: true,
      owner_unit_id: primaryUnit.unit_id,
      owner_unit_code: primaryUnit.unit_code,
      owner_unit_name: primaryUnit.unit_name,
      routing_status: matchedUnits.length > 1 ? 'REVIEW_REQUIRED' : 'ASSIGNED',
    },
    proposed_subtasks: proposedSubtasks,
    copilot_advice: {
      first_aid_steps: firstAidSteps,
      can_auto_decompose: proposedSubtasks.length >= 2,
      summary_message:
        proposedSubtasks.length >= 2
          ? `Phát hiện sự cố liên quan ${proposedSubtasks.length} đơn vị (${proposedSubtasks
              .map(item => item.unit_name)
              .join(' + ')}). Khuyến nghị tự động phân rã Subtasks đa đơn vị.`
          : `Đơn vị phụ trách chính: ${primaryUnit.unit_name}. Cam kết phản hồi trong ${sla.response_minutes} phút và xử lý trong ${sla.resolution_minutes} phút.`,
    },
  };
}

function mergeSimulationResult(inputText, apiData) {
  const fallback = buildDeterministicSimulation(inputText);
  if (!apiData || typeof apiData !== 'object') return fallback;

  const priority = apiData.priority || fallback.priority;
  const slaPreview =
    apiData.sla_preview && apiData.sla_preview.response_minutes
      ? apiData.sla_preview
      : SLA_BY_PRIORITY[priority] || fallback.sla_preview;

  const routingPreview =
    apiData.routing_preview && apiData.routing_preview.owner_unit_name
      ? apiData.routing_preview
      : fallback.routing_preview;

  const proposedSubtasks =
    Array.isArray(apiData.proposed_subtasks) && apiData.proposed_subtasks.length > 0
      ? apiData.proposed_subtasks
      : fallback.proposed_subtasks;

  const firstAidSteps =
    Array.isArray(apiData.copilot_advice?.first_aid_steps) &&
    apiData.copilot_advice.first_aid_steps.length > 0
      ? apiData.copilot_advice.first_aid_steps
      : fallback.copilot_advice.first_aid_steps;

  const rawEvidenceKeywords = apiData.priority_evidence?.matched_keywords
    ? apiData.priority_evidence.matched_keywords
    : apiData.priority_evidence?.matched_rule_keyword
      ? [apiData.priority_evidence.matched_rule_keyword]
      : fallback.priority_evidence.matched_keywords;

  return {
    ...fallback,
    ...apiData,
    priority,
    priority_evidence: {
      ...fallback.priority_evidence,
      ...(apiData.priority_evidence || {}),
      matched_keywords: rawEvidenceKeywords,
    },
    sla_preview: slaPreview,
    routing_preview: routingPreview,
    proposed_subtasks: proposedSubtasks,
    copilot_advice: {
      ...fallback.copilot_advice,
      ...(apiData.copilot_advice || {}),
      first_aid_steps: firstAidSteps,
      can_auto_decompose:
        apiData.copilot_advice?.can_auto_decompose ?? proposedSubtasks.length >= 2,
    },
  };
}

export default function SmartCopilotWidget({ preview = false, url }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [simulating, setSimulating] = useState(false);
  const [result, setResult] = useState(null);

  const resolveUrl = targetPath => {
    if (typeof url === 'function') return url(targetPath);
    return targetPath + (preview ? '?preview=1' : '');
  };

  async function runDiagnosis(inputText) {
    const text = String(inputText ?? prompt).trim();
    if (!text) return;

    setSimulating(true);
    const impact =
      text.toLowerCase().includes('toàn trường') || text.toLowerCase().includes('server')
        ? 'organization'
        : text.toLowerCase().includes('phòng')
          ? 'department'
          : 'individual';

    try {
      if (preview) {
        setResult(buildDeterministicSimulation(text));
        return;
      }

      const apiResponse = await simulateViaApi({
        title: text.slice(0, 120),
        description: text,
        impact,
      });
      setResult(mergeSimulationResult(text, apiResponse));
    } catch {
      setResult(buildDeterministicSimulation(text));
    } finally {
      setSimulating(false);
    }
  }

  function handlePresetClick(presetText) {
    setPrompt(presetText);
    runDiagnosis(presetText);
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    runDiagnosis(prompt);
  }

  function handleNavigateCreateTicket() {
    setOpen(false);
    navigate(resolveUrl('/tickets/new'), { state: { copilotPrompt: prompt } });
  }

  const matchedKeywords = result?.priority_evidence?.matched_keywords || [];
  const proposedSubtasks = result?.proposed_subtasks || [];
  const hasMultipleUnits =
    proposedSubtasks.length >= 2 || Boolean(result?.copilot_advice?.can_auto_decompose);

  return (
    <div className={`copilot-widget ${open ? 'is-open' : ''}`}>
      {open && (
        <section
          className="copilot-drawer panel"
          aria-label="Trợ lý AI Chẩn đoán & Phân loại (Smart IT Copilot)"
        >
          <header className="copilot-header">
            <div className="copilot-header-brand">
              <span className="copilot-brand-icon" aria-hidden="true">
                <Bot size={18} />
              </span>
              <div>
                <strong>Trợ lý AI Chẩn đoán &amp; Phân loại (Smart IT Copilot)</strong>
                <small>Tự xử lý nhanh · Dự báo SLA &amp; Phân rã đa đơn vị</small>
              </div>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label="Đóng Smart IT Copilot"
              onClick={() => setOpen(false)}
            >
              <X size={17} />
            </button>
          </header>

          <div className="copilot-body">
            <div className="copilot-presets" aria-label="Tình huống mẫu">
              <span className="copilot-section-caption">Thử nhanh tình huống sự cố:</span>
              <div className="copilot-preset-chips">
                {COPILOT_PRESETS.map(preset => (
                  <button
                    key={preset}
                    type="button"
                    className="copilot-chip"
                    onClick={() => handlePresetClick(preset)}
                  >
                    <Sparkles size={13} aria-hidden="true" />
                    <span>{preset}</span>
                  </button>
                ))}
              </div>
            </div>

            <form className="copilot-form" onSubmit={handleFormSubmit}>
              <label className="copilot-input-label">
                <span>Mô tả triệu chứng sự cố CNTT ({prompt.length}/500)</span>
                <textarea
                  rows={2}
                  aria-label="Mô tả triệu chứng sự cố CNTT"
                  placeholder="Nhập mô tả sự cố (VD: Phòng lab mất Wi-Fi và máy in không nhận lệnh)…"
                  value={prompt}
                  maxLength={500}
                  onChange={event => setPrompt(event.target.value)}
                />
              </label>
              <button
                type="submit"
                className="button primary copilot-submit-btn"
                disabled={simulating || !prompt.trim()}
              >
                <Send size={15} aria-hidden="true" />
                <span>{simulating ? 'Đang chẩn đoán…' : 'Chẩn đoán & Phân loại'}</span>
              </button>
            </form>

            {result && (
              <div className="copilot-results" role="region" aria-label="Kết quả chẩn đoán Copilot">
                {result.ai_answer && (
                  <div className="copilot-card copilot-ai-card">
                    <div className="copilot-card-head">
                      <Sparkles size={15} aria-hidden="true" />
                      <strong>Tư vấn AI theo ngữ cảnh dự án</strong>
                      <span className="badge">{result.ai_source?.startsWith('gemini') ? 'Gemini AI' : 'Rule-based'}</span>
                    </div>
                    <p className="copilot-ai-text">{result.ai_answer}</p>
                  </div>
                )}
                <div className="copilot-card copilot-triage-card">
                  <div className="copilot-card-head">
                    <ShieldAlert size={15} aria-hidden="true" />
                    <strong>Kết quả Triage &amp; SLA dự kiến</strong>
                  </div>
                  <div className="copilot-triage-grid">
                    <div className="copilot-triage-item">
                      <small>Mức độ ưu tiên</small>
                      <span className={`badge ${result.priority}`}>
                        {result.priority} · {priorities[result.priority] || result.priority}
                      </span>
                    </div>
                    <div className="copilot-triage-item">
                      <small>Đơn vị phụ trách chính</small>
                      <strong className="copilot-unit-pill">
                        {result.routing_preview?.owner_unit_name || 'IT Mạng'}
                      </strong>
                    </div>
                    <div className="copilot-triage-item">
                      <small>Cam kết SLA</small>
                      <span className="copilot-sla-text">
                        <Clock3 size={13} aria-hidden="true" />
                        Phản hồi {result.sla_preview?.response_minutes ?? 30} phút · Xử lý{' '}
                        {result.sla_preview?.resolution_minutes ?? 240} phút
                      </span>
                    </div>
                    <div className="copilot-triage-item">
                      <small>Từ khóa nhận diện</small>
                      <div className="copilot-keyword-tags">
                        {matchedKeywords.map(kw => (
                          <span key={kw} className="copilot-kw-tag">
                            {kw}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="copilot-card copilot-runbook-card">
                  <div className="copilot-card-head">
                    <Wrench size={15} aria-hidden="true" />
                    <strong>Checklist tự xử lý nhanh (First-Aid Runbook)</strong>
                  </div>
                  <ol className="copilot-runbook-list">
                    {(result.copilot_advice?.first_aid_steps || []).map((step, index) => (
                      <li key={index}>
                        <CheckCircle2 size={14} aria-hidden="true" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {hasMultipleUnits && (
                  <div className="copilot-card copilot-subtasks-card">
                    <div className="copilot-card-head">
                      <GitBranch size={15} aria-hidden="true" />
                      <strong>Đề xuất phân rã Subtasks đa đơn vị</strong>
                    </div>
                    <p className="copilot-subtasks-desc">
                      Phát hiện nhiều chuyên môn trong cùng yêu cầu. Hệ thống đề xuất tách{' '}
                      {proposedSubtasks.length} nhiệm vụ phối hợp song song:
                    </p>
                    <ul className="copilot-proposed-list">
                      {proposedSubtasks.map((task, idx) => (
                        <li key={`${task.unit_code}-${idx}`}>
                          <span className="subtask-unit-badge">
                            {task.unit_name} ({task.unit_code})
                          </span>
                          <span>{task.title}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <button
                  type="button"
                  className="button dark copilot-create-cta"
                  onClick={handleNavigateCreateTicket}
                >
                  <span>Chuyển sang Tạo Ticket với nội dung này</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      <button
        type="button"
        className="copilot-fab"
        aria-expanded={open}
        onClick={() => setOpen(current => !current)}
      >
        <Bot size={18} aria-hidden="true" />
        <span>Trợ lý AI Chẩn đoán &amp; Phân loại (Smart IT Copilot)</span>
      </button>
    </div>
  );
}
