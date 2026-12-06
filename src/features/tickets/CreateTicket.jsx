import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Paperclip, X } from 'lucide-react';
import { apiClient } from '../../api/client';
import {useToolboxSession} from '../../components/ToolboxSessionProvider';

const imageTypes = ['image/png', 'image/jpeg', 'image/webp'];
const maxImageBytes = 10 * 1024 * 1024;

export default function CreateTicket({ categories, onSubmit, onCancel, busy, preview, idempotent, automaticCategory = false, initialCopilotPrompt = '', useToolboxDraft = false }) {
  const copilotPrompt = typeof initialCopilotPrompt === 'string' ? initialCopilotPrompt.trim() : '';
  const {draftReport,draftDiagnosticId}=useToolboxSession();
  const report = useToolboxDraft ? draftReport.slice(0, draftDiagnosticId?19000:9500) : '';
  const initialTitle = report ? (draftDiagnosticId?'Yêu cầu hỗ trợ sau chẩn đoán':'Yêu cầu hỗ trợ sau tự kiểm tra') : copilotPrompt ? copilotPrompt.slice(0, 120) : '';
  const initialDescription = report || copilotPrompt || '';

  const [file, setFile] = useState(null);
  const [attachDiagnostic,setAttachDiagnostic]=useState(false);
  const [fileError, setFileError] = useState('');
  const [formError, setFormError] = useState('');
  const [image, setImage] = useState('');
  const [dragging, setDragging] = useState(false);
  const [titleValue, setTitleValue] = useState(initialTitle);
  const [similarHints, setSimilarHints] = useState({ tickets: [], hotspots: [] });
  const fileInputRef = useRef(null);
  const titleRef = useRef(null);
  const descriptionRef = useRef(null);
  const attempt = useRef(null);

  useEffect(() => {
    if (preview) return undefined;
    const query = titleValue.trim();
    if (query.length < 4) {
      setSimilarHints({ tickets: [], hotspots: [] });
      return undefined;
    }
    let active = true;
    const timer = setTimeout(() => {
      apiClient(`/tickets/similar?q=${encodeURIComponent(query)}`)
        .then(result => {
          if (active && result && typeof result === 'object') {
            setSimilarHints({
              tickets: Array.isArray(result.tickets) ? result.tickets : [],
              hotspots: Array.isArray(result.hotspots) ? result.hotspots : [],
            });
          }
        })
        .catch(() => {
          if (active) setSimilarHints({ tickets: [], hotspots: [] });
        });
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [titleValue, preview]);

  useEffect(() => {
    if (!file) { setImage(''); return; }
    const objectUrl = URL.createObjectURL(file);
    setImage(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  function choose(selected) {
    if (!selected) return;
    if (!imageTypes.includes(selected.type) || selected.size > maxImageBytes) {
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFileError('Chọn ảnh PNG, JPG hoặc WebP tối đa 10 MB.');
      return;
    }
    setFileError('');
    setFile(selected);
  }

  function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get('title') || '').trim();
    const description = String(data.get('description') || '').trim();
    const categoryId = automaticCategory && data.get('category') === 'auto' ? null : Number(data.get('category'));
    if (!title) { setFormError('Nhập tiêu đề mô tả sự cố.'); titleRef.current?.focus(); return; }
    if (!description) { setFormError('Nhập mô tả chi tiết để đội IT xử lý.'); descriptionRef.current?.focus(); return; }
    if (!(automaticCategory && categoryId === null) && (!Number.isSafeInteger(categoryId) || categoryId < 1)) { setFormError('Chọn danh mục sự cố.'); return; }
    setFormError('');
    const fields = { title, description, impact: data.get('impact'), category_id: categoryId };
    if(useToolboxDraft&&draftDiagnosticId&&attachDiagnostic)fields.diagnostic_session_id=draftDiagnosticId;
    if ((idempotent||(useToolboxDraft&&draftDiagnosticId)) && globalThis.crypto?.randomUUID) {
      const key = JSON.stringify(fields);
      if (attempt.current?.key !== key) attempt.current = { key, id: globalThis.crypto.randomUUID() };
      fields.request_id = attempt.current.id;
    }
    onSubmit(fields, file);
  }

  return <div className="create-page">
    <header><h1>Tạo Yêu Cầu Hỗ Trợ Mới</h1><p>Mô tả sự cố và đính kèm ảnh để đội IT hỗ trợ bạn nhanh hơn.</p></header>
    <form className="ticket-form" onSubmit={submit}>
      {formError && <p className="field-error" role="alert">{formError}</p>}
      {useToolboxDraft&&draftDiagnosticId&&<section className="panel" style={{padding:16,marginBottom:20}}><h2 style={{fontSize:16}}>Chẩn đoán gốc đang ở hồ sơ riêng</h2><p style={{fontSize:13}}>Mô tả bên dưới có thể chỉnh sửa. Đính kèm bản gốc sẽ chia sẻ toàn bộ báo cáo đã lưu, kể cả phần bạn xóa khỏi mô tả.</p><details><summary>Xem bản chẩn đoán gốc trước khi chia sẻ</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',maxHeight:260,overflow:'auto',fontSize:12}}>{draftReport}</pre></details><label style={{display:'flex',flexDirection:'row',alignItems:'flex-start',gap:9,marginTop:12}}><input type="checkbox" checked={attachDiagnostic} onChange={e=>setAttachDiagnostic(e.target.checked)} style={{width:18,height:18,minHeight:18,flexShrink:0}}/>Đính kèm bản chẩn đoán gốc đầy đủ cho người được phép xem ticket</label><small>Bỏ chọn để chỉ gửi nội dung mô tả bạn đã kiểm tra/chỉnh sửa.</small></section>}
      <label>Tiêu đề sự cố *
        <input ref={titleRef} name="title" autoComplete="off" defaultValue={initialTitle} placeholder="Ví dụ: Không vào được hệ thống LMS…" required maxLength={255} onInput={event => { setFormError(''); setTitleValue(event.currentTarget.value); }} />
      </label>
      {(similarHints.tickets.length > 0 || similarHints.hotspots.length > 0) && (
        <aside className="panel similar-tickets-panel" role="status" aria-live="polite">
          <strong>Phòng ngừa trùng lặp (Error Prevention)</strong>
          {similarHints.hotspots.map(spot => (
            <p key={`${spot.dimension}-${spot.id ?? spot.name}`} className="similar-hotspot-note">
              Đang có sự cố diện rộng: <strong>{spot.name}</strong> ({spot.ticket_count} ticket trong {spot.window_minutes || 60} phút qua).
            </p>
          ))}
          {similarHints.tickets.length > 0 && (
            <ul className="similar-tickets-list">
              {similarHints.tickets.map(item => (
                <li key={item.id}>
                  <span className={`badge ${item.priority}`}>{item.priority}</span>
                  <span>{item.ticket_code} — {item.title}</span>
                  <small>{item.status}</small>
                </li>
              ))}
            </ul>
          )}
        </aside>
      )}
      <div className="form-grid">
        <label>Mức độ ảnh hưởng *
          <select name="impact" defaultValue="individual"><option value="individual">Cá nhân</option><option value="department">Phòng ban</option><option value="organization">Toàn tổ chức</option></select>
        </label>
        <label>Danh mục *
          <select key={automaticCategory ? 'automatic' : 'manual'} name="category" required defaultValue={automaticCategory ? 'auto' : ''}><option value="" disabled>Chọn danh mục…</option>{automaticCategory && <option value="auto">Tự động phân loại</option>}{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
          {automaticCategory && <span className="field-hint">Chọn tự động nếu chưa biết danh mục. Nội dung chưa rõ sẽ được Admin điều phối.</span>}
        </label>
      </div>
      <label>Mô tả chi tiết *
        <textarea ref={descriptionRef} name="description" autoComplete="off" defaultValue={initialDescription} required maxLength={20000} rows={8} placeholder="Sự cố xảy ra khi nào? Bạn đã thử những cách nào?" onInput={() => setFormError('')} onPaste={event => choose([...event.clipboardData.files][0])} />
        <span className="field-hint">Có thể dán ảnh từ clipboard bằng Ctrl+V.</span>
      </label>
      <div className={`upload upload-dropzone ${dragging ? 'is-dragging' : ''}`}
        onDragEnter={event => { event.preventDefault(); setDragging(true); }}
        onDragOver={event => { event.preventDefault(); setDragging(true); }}
        onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
        onDrop={event => { event.preventDefault(); setDragging(false); choose(event.dataTransfer.files[0]); }}>
        <input ref={fileInputRef} id="ticket-attachment" className="file-input" type="file" accept="image/png,image/jpeg,image/webp" aria-describedby="ticket-attachment-help" onChange={event => choose(event.target.files[0])} />
        <label htmlFor="ticket-attachment" className="button secondary file-trigger"><Paperclip size={16} aria-hidden="true" />Chọn ảnh</label>
        <small id="ticket-attachment-help">{preview ? 'Kéo ảnh vào đây hoặc chọn ảnh · Chỉ xem trước trong chế độ mẫu' : 'Kéo ảnh vào đây hoặc chọn ảnh · PNG, JPG, WebP · Tối đa 10 MB · Lưu riêng tư'}</small>
      </div>
      {fileError && <p className="field-error" role="alert">{fileError}</p>}
      {file && <div className="file-preview"><img src={image} width="88" height="66" alt="Ảnh đính kèm xem trước"/><div><strong>{file.name}</strong><small>Đã chọn ảnh · chưa tải lên máy chủ</small></div><button type="button" className="icon-button" aria-label="Bỏ ảnh" onClick={() => { setFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}><X size={18}/></button></div>}
      <footer><button className="button secondary" type="button" onClick={onCancel}>Hủy bỏ</button><button className="button dark" disabled={busy || categories.length === 0}>{busy ? 'Đang gửi…' : 'Gửi yêu cầu'}<ArrowRight size={16} aria-hidden="true"/></button></footer>
    </form>
  </div>;
}
