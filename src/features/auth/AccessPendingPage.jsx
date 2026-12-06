import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Clock3, RefreshCw } from 'lucide-react';
import { apiClient } from '../../api/client';

const messages = {
  PENDING_APPROVAL: ['Đang chờ phê duyệt', 'Danh tính Google đã được xác minh. Quản trị viên sẽ xem xét yêu cầu truy cập của bạn.'],
  APPROVED: ['Yêu cầu đã được duyệt', 'Đăng nhập lại bằng Google để mở phiên làm việc với quyền được cấp.'],
  REJECTED: ['Yêu cầu chưa được chấp thuận', 'Liên hệ quản trị viên Helpdesk nếu bạn cần được xem xét lại.'],
  NO_REQUEST: ['Chưa có yêu cầu truy cập', 'Đăng nhập bằng Google để gửi yêu cầu tới quản trị viên.'],
};
export default function AccessPendingPage() {
  const [status, setStatus] = useState('PENDING_APPROVAL');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  async function refresh() {
    setBusy(true); setError('');
    try { setStatus((await apiClient('/auth/access-status')).status); }
    catch { setError('Không thể kiểm tra trạng thái. Vui lòng thử lại.'); }
    finally { setBusy(false); }
  }
  useEffect(() => { refresh(); }, []);
  const [title, description] = messages[status] || messages.NO_REQUEST;
  return <main className="access-page"><section className="panel access-card">
    <span className="access-icon">{status === 'APPROVED' ? <ShieldCheck size={30}/> : <Clock3 size={30}/>}</span>
    <small>SMART IT HELPDESK</small><h1>{title}</h1><p>{description}</p>
    <p>Ticket, chat, báo cáo và trợ lý Helpdesk chỉ khả dụng sau khi tài khoản được phê duyệt.</p>
    {error && <p role="alert" className="alert">{error}</p>}
    <div className="access-actions"><button className="button secondary" onClick={refresh} disabled={busy}><RefreshCw size={16}/>{busy ? 'Đang kiểm tra…' : 'Kiểm tra lại'}</button>
      <a className="button primary" href="/api/v1/auth/google">Đăng nhập lại với Google</a></div>
    <Link to="/login">Về trang đăng nhập</Link>
  </section></main>;
}
