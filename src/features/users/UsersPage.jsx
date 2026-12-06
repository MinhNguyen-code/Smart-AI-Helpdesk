import { useEffect, useState } from 'react';
import { Eye, EyeOff, UserCheck, UserX } from 'lucide-react';
import { apiClient } from '../../api/client';
import { displayName, maskEmail } from '../../utils/privacy';

const roles = ['ADMIN', 'IT_AGENT', 'END_USER'];
const previewUsers = [
  { id: 1, email: 'admin@example.invalid', full_name: 'Quản trị viên', role: 'ADMIN', is_active: true, google_linked: true },
  { id: 2, email: 'agent@example.invalid', full_name: 'Kỹ thuật viên', role: 'IT_AGENT', is_active: true, google_linked: true },
  { id: 3, email: 'user@example.invalid', full_name: 'Người gửi', role: 'END_USER', is_active: true, google_linked: false },
];
function AdminEmail({ email, name }) {
  const [visible, setVisible] = useState(false);
  return <span className="admin-email"><span>{visible ? email : maskEmail(email)}</span>
    <button type="button" className="icon-button" aria-label={`${visible ? 'Ẩn' : 'Xem'} email ${name}`} aria-pressed={visible} onClick={() => setVisible(!visible)}>
      {visible ? <EyeOff size={14}/> : <Eye size={14}/>}</button></span>;
}
function UserRow({ user, onSave, busy, self }) {
  const [role, setRole] = useState(user.role);
  const [active, setActive] = useState(Boolean(user.is_active));
  const name = displayName(user.full_name, `Thành viên #${user.id}`);
  return <tr><td><strong>{name}{self && ' (bạn)'}</strong><AdminEmail email={user.email} name={name}/></td>
    <td>{self ? user.role : <select aria-label={`Vai trò ${name}`} value={role} onChange={event => setRole(event.target.value)}>{roles.map(value => <option key={value}>{value}</option>)}</select>}</td>
    <td>{self ? 'Đang hoạt động' : <label className="check-label"><input type="checkbox" checked={active} onChange={event => setActive(event.target.checked)}/> {active ? 'Đang hoạt động' : 'Tạm khóa'}</label>}</td>
    <td>{user.google_linked ? 'Đã liên kết' : 'Chờ Google'}</td>
    <td>{self ? '—' : <button className="button secondary" disabled={busy || (role === user.role && active === Boolean(user.is_active))} onClick={() => onSave(user.id, { role, is_active: active })}>Lưu</button>}</td></tr>;
}
export default function UsersPage({ preview, mutate, selfId }) {
  const [users, setUsers] = useState(preview ? previewUsers : []);
  const [requests, setRequests] = useState([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('END_USER');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    const [accounts, pending] = await Promise.all([apiClient('/users'), apiClient('/users/access-requests')]);
    setUsers(accounts); setRequests(pending);
  };
  useEffect(() => { if (!preview) refresh().catch(failure => setError(failure.message)); }, [preview]);
  async function run(work) { setBusy(true); setError(''); try { await work(); } catch (failure) { setError(failure.message); } finally { setBusy(false); } }
  async function add(event) { event.preventDefault(); await run(async () => {
    const created = preview ? { id: Date.now(), email: email.trim().toLowerCase(), full_name: 'Chờ đăng nhập Google', role, is_active: true, google_linked: false }
      : await mutate('/users', 'POST', { email: email.trim(), role });
    setUsers(current => [...current, created]); setEmail(''); setNotice('Đã phê duyệt tài khoản.');
  }); }
  async function save(id, fields) { await run(async () => {
    const updated = preview ? { ...users.find(user => user.id === id), ...fields } : await mutate(`/users/${id}`, 'PATCH', fields);
    setUsers(current => current.map(user => user.id === id ? updated : user)); setNotice('Đã cập nhật tài khoản.');
  }); }
  async function decide(request, decision) { await run(async () => {
    await mutate(`/users/access-requests/${request.id}/decision`, 'POST', { decision, version: request.version });
    await refresh(); setNotice(decision === 'APPROVE' ? 'Đã duyệt với quyền END_USER.' : 'Đã từ chối yêu cầu.');
  }); }
  return <><header className="page-header"><div><small>QUẢN TRỊ HỆ THỐNG / NGƯỜI DÙNG</small><h1>Tài khoản và Vai trò</h1><p>Phê duyệt quyền truy cập sau khi danh tính Google đã được xác minh.</p></div></header>
    {error && <p className="alert" role="alert">{error}</p>}{notice && <p className="notice" role="status">{notice}</p>}
    <section className="panel users-panel" aria-labelledby="access-review-title"><h2 id="access-review-title">Yêu cầu chờ phê duyệt</h2>
      <p>Tài khoản chờ duyệt chưa được truy cập dữ liệu nội bộ. Phê duyệt mới luôn bắt đầu với quyền END_USER.</p>
      {requests.filter(item => item.status === 'PENDING_APPROVAL').length === 0 && <p className="empty">Chưa có yêu cầu đang chờ.</p>}
      {requests.filter(item => item.status === 'PENDING_APPROVAL').map(item => <article className="access-request-row" key={item.id}>
        <div><strong>{displayName(item.full_name)}</strong><AdminEmail email={item.email} name={displayName(item.full_name)}/></div>
        <span className="badge">Chờ phê duyệt</span><button className="button primary" disabled={busy} onClick={() => decide(item, 'APPROVE')}><UserCheck size={15}/>Duyệt END_USER</button>
        <button className="button secondary" disabled={busy} onClick={() => decide(item, 'REJECT')}><UserX size={15}/>Từ chối</button></article>)}
    </section>
    <section className="panel users-panel"><h2>Thêm tài khoản vào danh sách cho phép</h2><form className="users-add" onSubmit={add}>
      <label>Email<input type="email" required maxLength={255} value={email} onChange={event => setEmail(event.target.value)} placeholder="name@example.com"/></label>
      <label>Vai trò<select value={role} onChange={event => setRole(event.target.value)}>{roles.map(value => <option key={value}>{value}</option>)}</select></label><button className="button primary" disabled={busy}>Phê duyệt</button></form></section>
    <div className="table-panel users-panel"><table><thead><tr><th>Người dùng</th><th>Vai trò</th><th>Trạng thái</th><th>Google</th><th>Thao tác</th></tr></thead><tbody>
      {users.map(user => <UserRow key={`${user.id}:${user.role}:${user.is_active}`} user={user} onSave={save} busy={busy} self={user.id === selfId && !preview}/>)}</tbody></table><footer>Hiển thị {users.length} tài khoản</footer></div>
  </>;
}
