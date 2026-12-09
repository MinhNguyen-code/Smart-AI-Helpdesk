import { useId, useRef, useState } from 'react';
import { Clock3, Paperclip } from 'lucide-react';
import { statuses } from '../previewData';
import TicketWorkflowActions from './TicketWorkflowActions';
import { kanbanColumn, workflowStatus } from './ticketWorkflow';
import TicketProgress from './TicketProgress';
import TicketSubtasksPanel from './TicketSubtasksPanel';
import TicketRoutingControls from '../routing/TicketRoutingControls';
import TicketRoutingInfo from '../routing/TicketRoutingInfo';
import TicketWorkPanel from './TicketWorkPanel';
import ServiceTicketPanel from '../catalog/ServiceTicketPanel';
import TicketRunbooksPanel from '../runbooks/TicketRunbooksPanel';
import TicketAssetsPanel from '../assets/TicketAssetsPanel';
import TicketIncidentsPanel from '../incidents/TicketIncidentsPanel';
import TicketCsatPanel from '../service-status/TicketCsatPanel';
import ContextAdvice from '../../components/ContextAdvice';
import '../catalog/catalog.css';

const base = import.meta.env.VITE_API_BASE_URL || '/api/v1';
const impacts = { individual: 'Cá nhân', department: 'Phòng ban', organization: 'Toàn tổ chức' };
const nextStep = { OPEN: 'Kiểm tra nội dung, nhận phụ trách và xác nhận tiếp nhận.', IN_PROGRESS: 'Xác minh sự cố, cập nhật người gửi và ghi kết quả khi đã xử lý.', PENDING_USER: 'Chờ người gửi bổ sung thông tin rồi tiếp tục xử lý.', RESOLVED: 'Theo dõi xác nhận đã khắc phục của người gửi.' };
const dateLabel = value => value ? new Date(value).toLocaleString('vi-VN') : 'Chưa có thời hạn';
function readPriorityEvidence(value) {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return null; }
}
const events = { CREATED: 'Tạo ticket', ROUTED: 'Phân tuyến nhóm hỗ trợ', ACKNOWLEDGED: 'Xác nhận tiếp nhận', COMMENT_ADDED: 'Thêm phản hồi', ASSIGNED: 'Phân công kỹ thuật viên', STATUS_CHANGED: 'Đổi trạng thái', ATTACHMENT_ADDED: 'Thêm ảnh đính kèm', SUBTASK_CREATED: 'Tạo nhiệm vụ phối hợp', SUBTASK_UPDATED: 'Cập nhật nhiệm vụ phối hợp' };
Object.assign(events, { INFORMATION_REQUESTED: 'Yêu cầu bổ sung thông tin', WORK_RESUMED: 'Tiếp tục xử lý', RESOLVED: 'Ghi nhận đã xử lý', CLOSED: 'Đóng ticket', REOPENED: 'Mở lại ticket' });
Object.assign(events,{WORK_RECORD_UPDATED:'Cập nhật hồ sơ xử lý',WORK_ENTRY_ADDED:'Ghi nhật ký nội bộ'});
export default function TicketDetail({ ticket, preview, user, categories, agents, busy, onStatus, onAcknowledge, onReply, onAssign, onUpload, onRefresh, onWorkflow, onRoute, onOpenSupport, onNavigate, mutate, Sla, Badge }) {
  const [drafts, setDrafts] = useState({ reply_public: '', reply_internal: '' });
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState('');
  const [visibility, setVisibility] = useState('reply_public');
  const [assignment, setAssignment] = useState('');
  const [showTools, setShowTools] = useState(false);
  const [workState,setWorkState]=useState({required:Boolean(ticket.work_plan_required),ready:false,summary:''});
  const fileInputId = useId();
  const workRef=useRef(null);
  const staff = ['ADMIN', 'IT_AGENT'].includes(user?.role || (preview ? 'ADMIN' : ''));
  const routing = ticket.routing_permissions;
  const handleStaff = staff && (!routing || routing.can_handle);
  const assignee = agents.find(agent => agent.id === ticket.assignee_id);
  const workflow = !preview && Array.isArray(ticket.allowed_actions);
  const can = name => workflow && ticket.allowed_actions.includes(name);
  const canAttach = workflow ? can('attach') : !routing || routing.can_attach;
  const publicReply = workflow ? can('reply_public') : !routing || routing.can_handle || ticket.reporter_id === user?.id;
  const internalReply = workflow ? can('reply_internal') : Boolean(routing?.can_internal);
  const replyAction = (visibility === 'reply_internal' && internalReply) || !publicReply ? 'reply_internal' : 'reply_public';
  const reply = drafts[replyAction];
  const setReply = value => setDrafts(current => ({ ...current, [replyAction]: value }));
  const uploadOversight = workflow && ticket.oversight_actions?.includes('attach');
  const replyOversight = workflow && ticket.oversight_actions?.includes(replyAction);
  const statusLabel = workflowStatus[ticket.status] || statuses[ticket.status];
  const historyValue = item => staff ? item.new_value || '' : item.event_type === 'COMMENT_ADDED' ? 'Đã lưu phản hồi trong hồ sơ'
    : item.event_type === 'ACKNOWLEDGED' ? 'Bộ phận IT đã tiếp nhận'
    : item.event_type === 'ASSIGNED' ? 'Đã cập nhật người phụ trách'
    : item.event_type === 'ATTACHMENT_ADDED' ? 'Ảnh được lưu riêng tư'
    : ({...statuses,...workflowStatus}[item.new_value] || 'Đã cập nhật tiến độ');
  const isReporter = user?.id != null && Number(ticket.reporter_id) === Number(user.id);
  const isAssignedStaff = staff && user?.id != null && Number(ticket.assignee_id) === Number(user.id);
  const canOpenChat = isReporter || isAssignedStaff || (preview && !staff);
  const chatReadOnly = !ticket.assignee_id || ['RESOLVED','CLOSED'].includes(ticket.status);
  const priorityEvidence = readPriorityEvidence(ticket.priority_evidence);
  const matchedKeywords = Array.isArray(priorityEvidence?.matched_keywords) ? priorityEvidence.matched_keywords.slice(0,5) : [];
  async function upload(event) {
    event.preventDefault();
    if (!file) return;
    const reason = new FormData(event.currentTarget).get('reason');
    if (await onUpload(file, reason)) setFile(null);
  }
  async function submitReply(event) {
    event.preventDefault();
    if (!reply.trim()) return;
    const reason = new FormData(event.currentTarget).get('reason');
    const ok = workflow ? await onWorkflow(replyAction, { message: reply, ...(reason ? { reason } : {}) })
      : routing ? await onReply(reply, replyAction === 'reply_internal' ? 'internal' : 'public') : await onReply(reply);
    if (ok) setReply('');
  }
  function choose(selected) {
    if (!selected) return;
    if (!['image/png','image/jpeg','image/webp'].includes(selected.type) || selected.size > 10 * 1024 * 1024) {
      setFileError('Chọn ảnh PNG, JPG hoặc WebP tối đa 10 MB.'); return;
    }
    setFileError(''); setFile(selected);
  }
  async function refresh() {
    setRefreshing(true);
    setRefreshMessage('');
    try {
      await onRefresh();
      setRefreshMessage('Đã cập nhật trạng thái.');
    } catch {
      setRefreshMessage('Không tải được trạng thái mới. Hãy thử lại.');
    } finally {
      setRefreshing(false);
    }
  }
  return <><TicketProgress status={kanbanColumn(ticket.status)} />
    {ticket.status === 'PENDING_USER' && <p className="muted">{staff ? 'Chờ người gửi bổ sung thông tin.' : 'Đội IT đang chờ bạn bổ sung thông tin.'}</p>}
    {canOpenChat && onOpenSupport && <div className="ticket-support-quick">
      <button className="button primary" type="button" onClick={onOpenSupport}>
        {chatReadOnly ? 'Xem hội thoại hỗ trợ' : isAssignedStaff&&!isReporter ? 'Nhắn người gửi' : 'Nhắn kỹ thuật viên'}
      </button>
      {!ticket.assignee_id && <small>Chat mở khi có kỹ thuật viên phụ trách. Bạn có thể bổ sung thông tin bằng phản hồi trong ticket.</small>}
    </div>}
    {!canOpenChat && staff && routing?.can_assign && !ticket.assignee_id && <p className="muted">Nhận phụ trách ticket để mở cuộc trò chuyện với người gửi.</p>}
    {staff && workState.required && <button className="button secondary work-jump" onClick={()=>{workRef.current.open=true;workRef.current.scrollIntoView({block:'start'});workRef.current.querySelector('summary')?.focus({preventScroll:true});}}>Đến hồ sơ xử lý IT</button>}
  {!preview && <div className="ticket-progress-refresh">
    <button type="button" className="button secondary" disabled={busy || refreshing} onClick={refresh}>
      {refreshing ? 'Đang cập nhật…' : 'Làm mới trạng thái'}
    </button>
    <span role="status">{refreshMessage}</span>
  </div>}
  <div className="ticket-mobile-summary"><div><strong>{staff?'Hạn xử lý SLA':'Thời hạn hỗ trợ'}</strong><Sla ticket={ticket} /></div>{staff&&<Badge priority={ticket.priority} />}</div>
  {routing && user?.role === 'IT_AGENT' && !routing.can_handle && ticket.reporter_id !== user.id && <p className="notice">Bạn có thể xem hàng chờ chung. Chỉ người được giao trong nhóm hoặc Admin được xử lý ticket.</p>}
  <div className="ticket-detail"><section>
    <h3>Mô tả chi tiết</h3><p className="description">{ticket.description}</p>
    <ServiceTicketPanel key={'service-'+ticket.id} ticket={ticket} user={user} onSaved={onRefresh}/>
    <div className="attachments"><h3>Tệp đính kèm</h3>{ticket.attachments?.length ? ticket.attachments.map(item => <a key={item.id} href={`${base}/tickets/${ticket.id}/attachments/${item.id}`} className="attachment-link"><Paperclip size={16} />{item.original_filename}<small>{Math.ceil(item.size_bytes / 1024)} KB</small></a>) : <p className="muted">Chưa có tệp đính kèm.</p>}
      {!preview && canAttach && <form className="attachment-form" onSubmit={upload}><input id={fileInputId} className="file-input" type="file" aria-label="Chọn ảnh đính kèm" accept="image/png,image/jpeg,image/webp" onChange={event => choose(event.target.files[0])} /><label htmlFor={fileInputId} className="button secondary file-trigger"><Paperclip size={16} aria-hidden="true"/>Chọn ảnh</label><span className="muted">{file?.name || 'Chưa chọn ảnh'}</span>{uploadOversight && <label>Lý do đính kèm<input name="reason" required maxLength={1000}/></label>}<button className="button secondary" disabled={!file || busy}>Tải ảnh lên</button></form>}
      {fileError && <p role="alert" className="urgent">{fileError}</p>}
    </div><hr />
      {ticket.diagnostic&&<section className="ticket-work ticket-diagnostic"><h3>Chẩn đoán do người gửi chia sẻ</h3><p>Thông tin người dùng và browser báo cáo; chưa phải nguyên nhân được IT xác minh.</p><details><summary>Xem báo cáo chẩn đoán · {ticket.diagnostic.id.slice(0,8)}</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',maxHeight:340,overflow:'auto',fontSize:12,lineHeight:1.8}}>{ticket.diagnostic.report}</pre></details></section>}
    {staff && handleStaff && !preview && <ContextAdvice key={`${ticket.id}:${ticket.version}`} title="Hỗ trợ xử lý và soạn phản hồi"
      consent="Gemini nhận nội dung ticket và các phản hồi công khai đã lọc từ hồ sơ này."
      request={mutate} payload={{ticket_id:Number(ticket.id),prompt:'Hỗ trợ xử lý sự cố IT trong ticket này. Tóm tắt mô tả và trao đổi công khai, chỉ rõ thông tin còn thiếu, đề xuất bước kiểm tra an toàn và gợi ý phản hồi để kỹ thuật viên xác nhận. Không suy đoán nguyên nhân hay xác nhận đã sửa.'}}
      fallback={<><p>{nextStep[ticket.status] || 'Xem lại hồ sơ và lịch sử trước khi tiếp tục.'}</p>{publicReply && <button className="button secondary" type="button" disabled={Boolean(drafts.reply_public.trim())} onClick={()=>{setVisibility('reply_public');setDrafts(current=>({...current,reply_public:'Chào bạn, bạn có thể cho biết sự cố bắt đầu lúc nào và có mã lỗi nào trên màn hình không? Vui lòng che thông tin đăng nhập nếu gửi ảnh. Cảm ơn bạn.'}));}}>Điền bản nháp hỏi thêm</button>}</>} />}
      {(staff || kanbanColumn(ticket.status) === 'RESOLVED') && <details className="core-disclosure" ref={workRef}><summary>{staff ? 'Hồ sơ xử lý IT' : 'Kết quả xử lý'}{staff && workState.required ? ' · cần hoàn tất trước khi ghi nhận đã xử lý' : ''}</summary><TicketWorkPanel ticket={ticket} user={user} preview={preview} onSaved={onRefresh} onState={setWorkState}/></details>}
      <details className="core-disclosure" onToggle={event=>setShowTools(event.currentTarget.open)}><summary>Thông tin và công cụ bổ sung</summary>{showTools && <><TicketCsatPanel key={'csat-'+ticket.id} {...{ticket,user,preview,mutate}}/>
        <TicketIncidentsPanel key={'incident-'+ticket.id} {...{ticket,user,preview,onNavigate}}/>
        <TicketAssetsPanel key={'assets-'+ticket.id} {...{ticket,user,preview,mutate,onNavigate}}/>
        <TicketRunbooksPanel key={'runbook-'+ticket.id} ticket={ticket} user={user} preview={preview} onSaved={onRefresh} onNavigate={onNavigate}/>
        {staff&&<TicketSubtasksPanel ticket={ticket} user={user} preview={preview} busy={busy} />}</>}</details>
    <hr />
    <h3>Lịch sử trao đổi</h3><div className="comments">{ticket.comments?.length ? ticket.comments.map(comment => <article key={comment.id}><span className="avatar tiny">U</span><div><strong>{comment.author_name || `Người dùng #${comment.author_id || 'mẫu'}`}</strong>{comment.visibility === 'internal' && <small> · Ghi chú nội bộ</small>}<p>{comment.message}</p></div></article>) : <p className="muted">Chưa có phản hồi.</p>}</div>
    {workflow && ticket.status === 'PENDING_USER' && user?.id === ticket.reporter_id && publicReply &&
      <p className="notice">Kỹ thuật viên đang chờ thông tin. Gửi phản hồi để tiếp tục xử lý.</p>}
    {(publicReply || internalReply) && <form onSubmit={submitReply}>
      {publicReply && internalReply && <label>Loại phản hồi<select value={replyAction} onChange={event => setVisibility(event.target.value)}><option value="reply_public">Công khai</option><option value="reply_internal">Nội bộ</option></select></label>}
      <label>{replyAction === 'reply_internal' ? 'Ghi chú nội bộ' : 'Phản hồi'}<textarea value={reply} onChange={event => setReply(event.target.value)} required maxLength={10000} placeholder="Nhập nội dung phản hồi…" /></label>
      {replyOversight && <label>Lý do can thiệp của quản trị viên<input name="reason" required maxLength={1000}/></label>}
      <div className="form-actions"><button className="button dark" disabled={busy}>{replyAction === 'reply_internal' ? 'Lưu ghi chú nội bộ' : 'Gửi phản hồi'}</button></div>
    </form>}
    <hr /><h3>{staff?'Nhật ký ticket':'Tiến trình hỗ trợ'}</h3><div className="history">{ticket.history?.length ? ticket.history.map(item => <p key={item.id}><strong>{events[item.event_type] || item.event_type}</strong><span>{historyValue(item)}{staff && (workflow || routing?.can_read_internal) && item.note ? ` · ${item.note}` : ''}</span><small>{new Date(item.created_at).toLocaleString('vi-VN')}</small></p>) : <p className="muted">Chưa có sự kiện nào.</p>}</div>
  </section><aside>
    {staff&&<TicketRoutingInfo ticket={ticket} />}
    {(routing?.can_route || ticket.can_route_legacy) && <TicketRoutingControls ticket={ticket} busy={busy} onRoute={onRoute} />}
    <div className="sla-box"><Clock3 size={19} /><strong>{staff?'THỜI HẠN SLA':'THỜI HẠN HỖ TRỢ'}</strong><Sla ticket={ticket} />
      <small>Phản hồi trước {dateLabel(ticket.response_deadline_at)}</small><small>Xử lý trước {dateLabel(ticket.resolution_deadline_at)}</small></div>
    <div className="detail-field"><strong>Tiếp nhận (ACK)</strong><span>{ticket.acknowledged_at ? new Date(ticket.acknowledged_at).toLocaleString('vi-VN') : 'Chưa tiếp nhận'}</span>{!workflow && handleStaff && !preview && !ticket.acknowledged_at && ticket.status !== 'RESOLVED' && <button type="button" className="button secondary" disabled={busy} onClick={onAcknowledge}>Xác nhận tiếp nhận</button>}</div>
    {workflow ? <div className="detail-field"><strong>Trạng thái</strong><span>{statusLabel}</span></div>
      : <label>Trạng thái<select value={ticket.status} disabled={busy || !handleStaff} onChange={event => onStatus(event.target.value)}>{Object.entries(statuses).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
    {workflow && ticket.closed_at && <div className="detail-field"><strong>Đóng lúc</strong><span>{new Date(ticket.closed_at).toLocaleString('vi-VN')}</span></div>}
    <div className="detail-field"><strong>Người phụ trách</strong><div className="assignee"><span className="avatar">IT</span>{assignee?.full_name || ticket.assignee_name || (ticket.assignee_id ? `Kỹ thuật viên #${ticket.assignee_id}` : 'Chưa phân công')}</div></div>
    {!workflow && !routing && !preview && staff && <label>Phân công<select value="" disabled={busy} onChange={event => { if (event.target.value) onAssign(Number(event.target.value)); }}><option value="">Chọn kỹ thuật viên…</option>{agents.filter(agent => user.role === 'ADMIN' || agent.id === user.id).map(agent => <option key={agent.id} value={agent.id}>{agent.full_name}</option>)}</select></label>}
    {routing?.can_assign && !preview && <form onSubmit={async event => {
      event.preventDefault();
      const reason = new FormData(event.currentTarget).get('assignment_reason');
      if (assignment && await onAssign(Number(assignment), reason)) setAssignment('');
    }}>
      <label>Phân công trong nhóm<select required value={assignment} onChange={event => setAssignment(event.target.value)}><option value="">Chọn kỹ thuật viên…</option>{(ticket.routing_assignable_agents || []).filter(agent => agent.id !== ticket.assignee_id && (user.role === 'ADMIN' || agent.id === user.id)).map(agent => <option key={agent.id} value={agent.id}>{agent.full_name}</option>)}</select></label>
      {ticket.assignee_id && <label>Lý do thay người phụ trách<input name="assignment_reason" required minLength={3} maxLength={1000} /></label>}
      <button className="button secondary" disabled={busy || !assignment}>Lưu phân công</button>
    </form>}
    {workflow && <TicketWorkflowActions ticket={ticket} agents={agents} userId={user?.id} busy={busy} onCommand={onWorkflow} workState={workState}/>}
    <div className="detail-field"><strong>Mã yêu cầu đầy đủ</strong><span className="work-preserve">{ticket.ticket_code}</span></div>
    <div className="detail-field"><strong>Danh mục</strong><span>{categories.find(category => category.id === ticket.category_id)?.name || 'Chưa phân loại'}</span></div>
    <div className="detail-field"><strong>Mức độ ảnh hưởng</strong><span>{impacts[ticket.impact] || ticket.impact}</span></div>
    <div className="detail-field"><strong>Mức độ ưu tiên</strong><Badge priority={ticket.priority} /></div>
    <div className="evidence"><strong>Lý do ưu tiên</strong><small>Quy tắc tự động</small><p>{priorityEvidence?.explanation || ticket.priority_reason || 'Hồ sơ này chưa có giải thích lưu kèm.'}</p>
      {matchedKeywords.length>0 && <p>Từ khóa nhận diện · {matchedKeywords.join(', ')}</p>}</div>
  </aside></div></>;
}
