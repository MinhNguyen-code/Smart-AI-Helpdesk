import { useEffect, useRef, useState } from 'react';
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
import './copilot-context.css';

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

export default function SmartCopilotWidget({ preview = false, url, user, ticketId, embedded = false, onOpenTicketById }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(embedded);
  const [prompt, setPrompt] = useState('');
  const [simulating, setSimulating] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [contextId, setContextId] = useState(ticketId || '');
  const [ticketOptions, setTicketOptions] = useState([]);
  const [diagnostics,setDiagnostics]=useState([]);
  const [diagnosticId,setDiagnosticId]=useState('');
  const [selectedSources,setSelectedSources]=useState({assets:false,work:false,investigations:false});
  const [useAI,setUseAI]=useState(false);
  const generation=useRef(0);
  const role = user?.role || 'END_USER';
  useEffect(()=>{setContextId(ticketId||'');},[ticketId]);
  useEffect(()=>{generation.current++;setResult(null);setError('');setSimulating(false);setDiagnosticId('');setSelectedSources({assets:false,work:false,investigations:false});},[contextId,user?.id,role]);
  useEffect(()=>{setUseAI(false);setDiagnosticId('');setDiagnostics([]);setContextId(ticketId||'');setPrompt('');},[user?.id,role]);
  useEffect(()=>()=>{generation.current++;},[]);
  useEffect(()=>{setDiagnostics([]);if(!open||preview||!user)return;let active=true;apiClient('/copilot/context-options'+(contextId?'?ticket_id='+contextId:'')).then(data=>{if(active)setDiagnostics(data.items||[]);}).catch(()=>{});return()=>{active=false;};},[open,preview,user?.id,role,contextId]);
  useEffect(()=>{setTicketOptions([]);if(!open||preview||ticketId||!user)return;let active=true;apiClient('/tickets?sort=updated').then(data=>{if(active)setTicketOptions(data.items||[]);}).catch(()=>{});return()=>{active=false;};},[open,preview,ticketId,user?.id,role]);
  const roleNames = { END_USER: 'Hỗ trợ người dùng', IT_AGENT: 'Trợ lý kỹ thuật viên', ADMIN: 'Trợ lý quản trị' };
  const presets = role === 'ADMIN' ? ['Phân tích KPI và SLA Helpdesk hiện tại', 'Gợi ý cải thiện routing và tồn đọng ticket']
    : role === 'IT_AGENT' ? ['Tóm tắt ticket và gợi ý phản hồi', 'Đánh giá SLA và ticket có thể trùng lặp'] : ['Máy tính của tôi không kết nối được Wi-Fi','Tôi không đăng nhập được tài khoản','Máy tính chạy chậm','Tôi cần hỗ trợ cài đặt phần mềm','Máy in không hoạt động','Yêu cầu hỗ trợ của tôi đang ở trạng thái nào?'];
  async function ask(text = prompt) {
    text = text.trim(); if (!text || simulating) return;
    const attempt=++generation.current;
    setPrompt(text); setSimulating(true); setError(''); setResult(null);
    try {
      if (preview) {
        const sample = buildDeterministicSimulation(text);
        setResult({ ...sample, ai_answer: 'Bản xem trước giao diện. Hãy mô tả mã lỗi, thời điểm và phạm vi ảnh hưởng; không gửi mật khẩu hoặc OTP.', ai_source: 'preview', role });
      } else {
        const csrf = await apiClient('/auth/csrf');
        const response=await apiClient('/copilot/ask', { method: 'POST', headers: { 'X-CSRF-Token': csrf.csrfToken },
          body: JSON.stringify({ prompt: text,use_ai:useAI,...(diagnosticId?{diagnostic_session_id:diagnosticId}:{}), ...(contextId ? { ticket_id:Number(contextId),include_assets:selectedSources.assets,...(role!=='END_USER'?{include_work:selectedSources.work,include_investigations:selectedSources.investigations}:{}) } : {}) }) });
        if(attempt===generation.current)setResult(response);
      }
    } catch (failure) { if(attempt===generation.current)setError(failure.message || 'Chưa thể nhận hướng dẫn. Nội dung câu hỏi vẫn được giữ.'); }
    finally { if(attempt===generation.current)setSimulating(false); }
  }
  const source = result?.ai_source || '';
  const label = source.startsWith('gemini-grounded') ? 'Gemini · dữ liệu được phép xem'
    : source === 'preview' ? 'Bản xem trước · dữ liệu minh họa'
    : source === 'policy-refusal' ? 'Giới hạn an toàn Helpdesk' : 'Hướng dẫn từ cơ sở tri thức · Gemini chưa khả dụng';
  const sourceLabel=source.startsWith('context-rules')?'Dữ liệu thực và hướng dẫn từ quy tắc · chưa dùng AI':label;
  const widgetTitle = role==='END_USER' ? 'Trợ lý hỗ trợ IT' : 'Smart IT Copilot';
  return <div className={`copilot-widget ${embedded?'copilot-embedded':''} ${open ? 'is-open' : ''}`}>
    {open && <section className="copilot-drawer panel" aria-label="Smart IT Copilot">
      <header className="copilot-header"><div className="copilot-header-brand"><span className="copilot-brand-icon"><Bot size={19}/></span><div><strong>{widgetTitle}</strong><small>{roleNames[role]} · Chỉ đọc dữ liệu được cấp quyền</small></div></div>{!embedded&&<button className="icon-button" aria-label="Đóng Smart IT Copilot" onClick={() => setOpen(false)}><X size={18}/></button>}</header>
      <div className="copilot-body">
        <p className="copilot-safety">Mô tả sự cố IT hoặc hỏi về Helpdesk. Không gửi mật khẩu, OTP hay khóa API. Đề xuất cần bạn kiểm tra trước khi thực hiện.</p>
        {ticketId && <p className="copilot-context">Ngữ cảnh: ticket #{ticketId} · quyền xem được kiểm tra tại máy chủ</p>}
        {!ticketId&&ticketOptions.length>0&&<label className="copilot-context">{role==='END_USER'?'Yêu cầu của bạn liên quan tới câu hỏi':'Ticket được phép xem'}<select disabled={simulating} value={contextId} onChange={event=>setContextId(event.target.value)}><option value="">Chưa chọn ticket</option>{ticketOptions.map(ticket=><option key={ticket.id} value={ticket.id}>#{ticket.ticket_code} · {ticket.title}</option>)}</select></label>}
        <details className="copilot-context-sources"><summary>Chọn dữ liệu hỗ trợ thêm</summary><p>Chỉ đọc nguồn bạn được phép xem. Cấu hình lấy từ bản đã chia sẻ trong ticket, không đọc kho thiết bị cá nhân.</p>
          {diagnostics.length>0?<label>Báo cáo của bạn hoặc đã chia sẻ trong ticket<select disabled={simulating} value={diagnosticId} onChange={e=>{setDiagnosticId(e.target.value);setResult(null);}}><option value="">Không dùng báo cáo</option>{diagnostics.map(r=><option key={r.id} value={r.id}>{r.category} · {r.outcome} · {new Date(r.created_at).toLocaleDateString('vi-VN')}</option>)}</select></label>:<p>Chưa có báo cáo chẩn đoán đã lưu để chọn.</p>}
          {contextId&&<fieldset disabled={simulating}><legend>Nguồn trong ticket đã chọn</legend>{[['assets','Cấu hình thiết bị đã chia sẻ'],...(role==='END_USER'?[]:[['work','Hồ sơ xử lý nội bộ'],['investigations','Điều tra Incident / Problem liên quan']])].map(([key,title])=><label key={key}><input type="checkbox" checked={selectedSources[key]} onChange={e=>{setSelectedSources(v=>({...v,[key]:e.target.checked}));setResult(null);}}/>{title}</label>)}</fieldset>}
        </details>
        <label className="copilot-ai-consent"><input disabled={simulating} type="checkbox" checked={useAI} onChange={e=>{setUseAI(e.target.checked);setResult(null);}}/>Dùng Gemini để diễn giải thêm nếu khả dụng</label>
        {useAI&&<p className="copilot-safety">Câu hỏi, nội dung ticket đã chọn, bài hướng dẫn phù hợp và các nguồn bạn bật sẽ được gửi cho Gemini sau khi lọc. Không gửi serial, vị trí hay danh tính từ thiết bị. Bỏ chọn để nhận hướng dẫn ngay trong hệ thống.</p>}
        {role === 'IT_AGENT' && !ticketId && <p>Mở một ticket để tóm tắt trao đổi, xem SLA hoặc tìm sự cố tương tự.</p>}
        <div className="copilot-preset-chips">{presets.map(text => <button className="copilot-chip" disabled={simulating} key={text} onClick={() => ask(text)}>{text}</button>)}</div>
        <form className="copilot-form" onSubmit={event => { event.preventDefault(); ask(); }}>
          <label htmlFor="copilot-question">Bạn cần hỗ trợ gì?</label><textarea disabled={simulating} id="copilot-question" value={prompt} maxLength={500} rows={3} onChange={event => {setPrompt(event.target.value);setResult(null);}} placeholder="Mô tả lỗi, thời điểm và phạm vi ảnh hưởng…"/>
          <button className="button dark" disabled={simulating || !prompt.trim()}><Send size={15}/>{simulating ? 'Đang kiểm tra…' : 'Nhận hướng dẫn'}</button>
        </form>
        {error && <p role="alert" className="form-error">{error} Bạn có thể thử lại.</p>}
        {simulating && <p role="status">Đang đọc ngữ cảnh được phép xem…</p>}
        {result && <div className="copilot-results" aria-live="polite"><span className="copilot-source">{sourceLabel}{source.endsWith('-cached') ? ' · bộ nhớ đệm riêng' : ''}</span>
          {!source.startsWith('gemini-grounded')&&result.guidance?<><div className="copilot-facts"><strong>Điều hệ thống đang ghi nhận</strong>{result.facts?.length>0?<ul>{result.facts.map((fact,i)=><li key={i}>{fact}</li>)}</ul>:<p>Chưa đủ dữ kiện riêng để kết luận nguyên nhân.</p>}</div><div className="copilot-guidance"><strong>Bạn có thể làm tiếp</strong><ul>{result.guidance.map((step,i)=><li key={i}>{step}</li>)}</ul></div></>:<p className="copilot-answer">{result.ai_answer}</p>}
          {source.startsWith('gemini-grounded')&&result.facts?.length>0&&<details><summary>Dữ kiện gốc để đối chiếu lời giải thích</summary><ul>{result.facts.map((fact,i)=><li key={i}>{fact}</li>)}</ul></details>}
          {result.sources?.length>0&&<div className="copilot-source-links"><strong>Nguồn đã đối chiếu</strong>{result.sources.map((item,i)=>['TICKET','ASSET_SNAPSHOT','WORK'].includes(item.kind)?<button key={i} className="button secondary" disabled={!onOpenTicketById} onClick={()=>onOpenTicketById?.(Number(item.id))}>{item.label}{item.version!=null?' · v'+item.version:''}</button>:['/guides','/service-status','/catalog','/runbooks','/incidents','/diagnostics','/dashboard'].includes(String(item.href||'').split('?')[0])?<button key={i} className="button secondary" onClick={()=>{setOpen(embedded);navigate(typeof url==='function'?url(item.href):item.href);}}>{item.label}{item.version!=null?' · v'+item.version:''}</button>:null)}</div>}
          {source!=='policy-refusal'&&result.mode!=='ANALYTICS'&&<div className="copilot-source-links"><button className="button secondary" onClick={()=>navigate('/diagnostics')}>Chẩn đoán có hướng dẫn</button><button className="button secondary" onClick={()=>navigate(role==='END_USER'?'/tools':'/technical-tools')}>Mở công cụ kiểm tra</button></div>}
          {result.priority && role!=='END_USER' && result.mode!=='ANALYTICS' && <div className="copilot-card"><strong>Phân loại dự kiến: {result.priority}</strong><p>Gợi ý từ quy tắc hiện hành; chưa tạo hoặc thay đổi ticket.</p>
            {result.sla_preview?.policy_active && <p>SLA cấu hình: phản hồi {result.sla_preview.response_minutes} phút · xử lý {result.sla_preview.resolution_minutes} phút</p>}
          </div>}
          {result.knowledge_ids?.length > 0 && <small>Nguồn: {result.knowledge_ids.join(', ')} · {result.knowledge_version}</small>}
          {source!=='policy-refusal'&&result.mode!=='ANALYTICS'&&(contextId?<button className="button secondary" disabled={!onOpenTicketById} onClick={()=>onOpenTicketById?.(Number(contextId))}>Mở ticket để bổ sung thông tin<ArrowRight size={15}/></button>:<button className="button secondary" onClick={() => { setOpen(false); navigate(typeof url === 'function' ? url('/tickets/new') : `/tickets/new${preview ? '?preview=1' : ''}`, { state: { copilotPrompt: prompt } }); }}>Chuyển sang Tạo Ticket với nội dung này<ArrowRight size={15}/></button>)}
        </div>}
      </div>
    </section>}
    {!embedded&&<button className="copilot-fab" aria-label={widgetTitle} aria-expanded={open} onClick={() => setOpen(value => !value)}><Bot size={18}/><span>{widgetTitle}</span></button>}
  </div>;
}
