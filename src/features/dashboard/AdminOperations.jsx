import { ArrowRight, BarChart3, Clock3, Columns3, Inbox, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import './operations.css';

function snapshotTime(raw) {
  if (!raw) return '';
  const utc = String(raw).replace(' ', 'T');
  const date = new Date(/Z$|[+-]\d\d:\d\d$/.test(utc) ? utc : utc + 'Z');
  return Number.isFinite(date.getTime()) ? date.toLocaleString('vi-VN', {dateStyle:'short', timeStyle:'short'}) : '';
}

export default function AdminOperations({ data, pending, error, retry }) {
  const queue = data?.serviceMetrics?.workload;
  const time = snapshotTime(queue?.asOfUtc);
  return <div className="ops-home">
    <header className="ops-header">
      <div><h1>Tổng quan sự cố</h1><p>Theo dõi hàng chờ và điều phối ticket giữa các đội hỗ trợ.</p></div>
      <Link className="button secondary" to="/dashboard"><BarChart3 size={16}/> Báo cáo hiệu suất</Link>
    </header>
    {pending && <p role="status">Đang tải hàng chờ…</p>}
    {error && <div role="alert" className="alert">{error} <button className="button secondary" onClick={retry}>Thử lại</button></div>}
    {data && !queue && <p>Chưa có dữ liệu hàng chờ.</p>}
    {queue && <>
      <section className="ops-queue" aria-labelledby="queue-title">
        <div className="ops-band"><h2 id="queue-title"><Inbox size={19}/> Hàng chờ hiện tại</h2>{time && <small>Cập nhật {time}</small>}</div>
        <div className="ops-counts">
          <div><strong>{queue.openTickets}</strong><span>Ticket đang mở</span></div>
          <div><strong>{queue.unassigned}</strong><span>Chưa phân công</span></div>
          <div><strong>{queue.waitingForUser}</strong><span>Chờ người dùng</span></div>
        </div>
        <div className="ops-queue-foot"><Link className="button primary" to="/tickets" state={{unassigned:true}}>Xem ticket chưa phân công <ArrowRight size={15}/></Link></div>
      </section>
      <div className="ops-grid">
        <section className="ops-card" aria-labelledby="teams-title">
          <h2 id="teams-title">Hàng chờ theo đội</h2>
          {queue.teams?.length ? <table><thead><tr><th>Đội phụ trách</th><th>Đang mở</th><th>Chưa giao</th></tr></thead>
            <tbody>{queue.teams.map(team => <tr key={team.unitId ?? 'none'}><th scope="row">{team.unitName}</th><td>{team.openTickets}</td><td>{team.unassigned}</td></tr>)}</tbody></table>
            : <p className="ops-empty">{queue.openTickets === 0 ? 'Các đội đã xử lý hết ticket đang mở.' : 'Chưa có số liệu theo đội.'}</p>}
          {queue.hasMore && <small>Hiển thị 20 đội có nhiều ticket đang mở nhất.</small>}
        </section>
        <nav className="ops-card ops-links" aria-labelledby="follow-title">
          <h2 id="follow-title">Theo dõi xử lý</h2>
          {[
            [ShieldAlert, 'Ticket quá hạn', '/tickets', {sla:'overdue'}],
            [Clock3, 'Ticket sắp đến hạn', '/tickets', {sla:'soon'}],
            [Columns3, 'Bảng Kanban', '/kanban']
          ].map(([Icon, label, path, state]) => <Link key={label} to={path} state={state}><Icon size={18}/><span>{label}</span><ArrowRight size={15}/></Link>)}
        </nav>
      </div>
    </>}
  </div>;
}
