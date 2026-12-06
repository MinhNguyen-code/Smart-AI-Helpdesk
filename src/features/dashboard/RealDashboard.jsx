import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { apiClient } from '../../api/client';
import { priorities } from '../previewData';

const colors = {P1:'var(--status-critical)',P2:'var(--status-high)',P3:'var(--status-medium)',P4:'var(--status-low)'};
const day = date => date.toISOString().slice(0, 10);
const viDate = value => value ? value.split('-').reverse().join('/') : '';
function duration(seconds) {
  if (seconds === null || seconds === undefined) return 'Chưa có dữ liệu';
  return seconds < 3600 ? `${Math.round(seconds / 60)} phút` : `${Math.round(seconds / 360) / 10} giờ`;
}
export function csvCell(value) {
  const raw = String(value ?? '');
  const text=/^[=+\-@\t\r]/.test(raw)?"'"+raw:raw;
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
function exportDashboardCsv(start, end, data) {
  if (!data?.summary) return;
  const rows = [
    ['Chi so', 'Gia tri', 'Ghi chu'],
    ['Khoang bao cao', `${start} -> ${end}`, ''],
    ['Tong so ticket', data.summary.total, ''],
    ['Da giai quyet', data.summary.resolvedCount ?? 0, ''],
    ['Ton dong dang mo', data.summary.openBacklogCount ?? 0, ''],
    ['Ty le giai quyet (%)', data.summary.resolutionRatePercent ?? 'N/A', ''],
    ['MTTA (giay)', data.summary.mttaSeconds ?? 'N/A', ''],
    ['MTTR (giay)', data.summary.mttrSeconds ?? 'N/A', ''],
    ['Tong su co INCIDENT',data.summary.incidentTotal??0,'Khong gom SERVICE_REQUEST'],
    ['MTTR su co (giay)',data.summary.incidentMttrSeconds??'N/A',`${data.summary.incidentMttrCount??0} su co co moc giai quyet hop le; tu created_at den resolved_at`],
    ['Tuan thu SLA (%)', data.summary.slaCompliancePercent ?? 'N/A', `${data.summary.slaCompliant}/${data.summary.slaEvaluated}`],
    ['Vi pham SLA', data.summary.slaBreachedCount ?? 0, ''],
    ['Tam dung SLA TB (giay)', data.summary.avgSlaPausedSeconds ?? 'N/A', ''],
    ['Tự phục vụ (%)',data.serviceMetrics?.selfService.percent??'N/A',`${data.serviceMetrics?.selfService.resolved??0}/${(data.serviceMetrics?.selfService.resolved??0)+(data.serviceMetrics?.selfService.unresolved??0)} kết quả đã đánh giá`],
    ['Tri thức được tái sử dụng',data.serviceMetrics?.knowledgeReuse.reuses??0,'Lượt chuyển hướng/người/bài/phiên bản/hành động/ngày UTC'],
    ['CSAT trung bình',data.serviceMetrics?.csat.averageRating??'N/A',`${data.serviceMetrics?.csat.responses??0}/${data.serviceMetrics?.csat.eligible??0} phản hồi/đủ điều kiện`],
    ['Ticket được mở lại',data.serviceMetrics?.reopened.tickets??0,`${data.serviceMetrics?.reopened.events??0} lượt mở lại`],
    ['Nhóm có tín hiệu sự cố lặp',data.serviceMetrics?.incidentRecurrence.groupCount??0,'Cùng danh mục/đội ở hai kỳ liền kề; chưa xác minh cùng nguyên nhân'],
    [],
    ['Muc do uu tien', 'So luong', 'Ty le (%)'],
    ...(data.prioritiesData || []).map(item => [item.priority, item.count, item.percent]),
    [],
    ['Danh muc su co', 'So luong', 'Ty le (%)'],
    ...(data.categories || []).map(item => [item.name, item.count, item.percent]),
    [],
    ['Chỉ số dịch vụ','Giá trị','Công thức / phạm vi'],
    ['Tự phục vụ (%)',data.serviceMetrics?.selfService.percent??'N/A',data.serviceMetrics?.selfService.formula||''],
    ['Knowledge reuses',data.serviceMetrics?.knowledgeReuse.reuses??0,data.serviceMetrics?.knowledgeReuse.formula||''],
    ['CSAT average',data.serviceMetrics?.csat.averageRating??'N/A',data.serviceMetrics?.csat.formula||''],
    ['Incident MTTR (seconds)',data.serviceMetrics?.mttr.incidentSeconds??'N/A',data.serviceMetrics?.mttr.formula||''],
    ['SLA compliance (%)',data.serviceMetrics?.sla.compliancePercent??'N/A',data.serviceMetrics?.sla.formula||''],
    ['Reopened tickets',data.serviceMetrics?.reopened.tickets??0,data.serviceMetrics?.reopened.formula||''],
    ['Incident repeat-reporting signals',data.serviceMetrics?.incidentRecurrence.groupCount??0,data.serviceMetrics?.incidentRecurrence.limitation||''],
    ['Current team backlog',data.serviceMetrics?.workload.openTickets??0,data.serviceMetrics?.workload.formula||''],
  ];
  const csv = '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `smart-helpdesk-report-${start}-to-${end}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}
export default function RealDashboard() {
  const [end, setEnd] = useState(() => day(new Date()));
  const [start, setStart] = useState(() => day(new Date(Date.now() - 6 * 86400000)));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setError(''); setData(null);
    const query = `?startDate=${start}&endDate=${end}`;
    apiClient(`/analytics/report${query}`)
      .then(report => { if (active) setData(report); })
      .catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [start, end, retry]);
  const distribution = data?.prioritiesData.map(item => ({ priority:item.priority, name: `${item.priority} — ${priorities[item.priority]}`, value: item.count, percent: item.percent })) || [];
  return <><header className="page-header"><div><small>BÁO CÁO THỐNG KÊ</small><h1>Báo Cáo Hiệu Suất</h1><p>Khoảng báo cáo: {viDate(start)} – {viDate(end)}</p></div><div className="date-filter"><label>Từ ngày<input type="date" value={start} max={end} onChange={event => setStart(event.target.value)}/></label><label>Đến ngày<input type="date" value={end} min={start} onChange={event => setEnd(event.target.value)}/></label><button type="button" className="button secondary csv-export-btn" disabled={!data} onClick={() => exportDashboardCsv(start, end, data)}>Xuất báo cáo CSV</button></div></header>
    {error && <div className="alert" role="alert">{error}<button className="button secondary" onClick={() => setRetry(value => value + 1)}>Thử lại</button></div>}
    {!data && !error && <div className="loading">Đang tải số liệu từ MySQL…</div>}
    {data && <>
      {data.hotspots?.hotspot_count > 0 && (
        <section className={`panel hotspots-panel ${data.hotspots.outage_detected ? 'is-critical' : ''}`} role="region" aria-label="Cảnh báo sự cố diện rộng">
          <div className="hotspots-head">
            <div>
              <strong>{data.hotspots.outage_detected ? '⚠ Cảnh báo nguy cơ sự cố diện rộng' : 'Theo dõi cụm sự cố bất thường'}</strong>
              <p className="muted">Cửa sổ {data.hotspots.window_minutes} phút gần nhất · Ngưỡng ≥ {data.hotspots.min_ticket_count} ticket</p>
            </div>
            <span className="badge P1">{data.hotspots.hotspot_count} cụm cảnh báo</span>
          </div>
          <div className="hotspots-list">
            {data.hotspots.hotspots.map(spot => (
              <div key={`${spot.dimension}-${spot.id ?? spot.name}`} className="hotspot-item">
                <div>
                  <strong>{spot.name}{spot.code ? ` (${spot.code})` : ''}</strong>
                  <small>{spot.recommendation}</small>
                </div>
                <div className="hotspot-metrics">
                  <span className={`badge ${spot.severity === 'CRITICAL' ? 'P1' : 'P2'}`}>{spot.severity}</span>
                  <span>{spot.ticket_count} ticket · {spot.distinct_reporters} người báo</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      <div className="kpis">{[
      ['Tổng số Ticket', data.summary.total, 'Ticket tạo trong khoảng ngày đã chọn'],
      ['Tiếp nhận TB — MTTA', duration(data.summary.mttaSeconds), 'Từ tạo ticket đến ACK đầu tiên'],
      ['Xử lý TB — MTTR', duration(data.summary.mttrSeconds), 'Mọi loại hồ sơ có mốc giải quyết'],
      ['Tuân thủ SLA', data.summary.slaCompliancePercent === null ? 'Chưa có dữ liệu' : `${data.summary.slaCompliancePercent}%`, `${data.summary.slaCompliant}/${data.summary.slaEvaluated} ticket đã giải quyết đạt cả hai hạn`],
    ].map(([label, value, note]) => <section className="panel" key={label}><span>{label}</span><strong>{value}</strong><small>{note}</small></section>)}</div>
      <section className="panel reliability-strip" aria-label="Chỉ số độ tin cậy hệ thống">
        <div className="reliability-strip-head">
          <strong>Chỉ số Độ tin cậy Hệ thống (Reliability Engineering)</strong>
          <small>Tổng hợp từ lịch sử xử lý & SLA Pause trong khoảng ngày đã chọn</small>
        </div>
        <div className="reliability-grid">
          <div><span>Tỷ lệ giải quyết</span><strong>{data.summary.resolutionRatePercent === null || data.summary.resolutionRatePercent === undefined ? 'Chưa có dữ liệu' : `${data.summary.resolutionRatePercent}%`}</strong><small>{data.summary.resolvedCount ?? 0}/{data.summary.total} đã xử lý</small></div>
          <div><span>Ticket vi phạm SLA</span><strong className={(data.summary.slaBreachedCount || 0) > 0 ? 'warn' : 'good'}>{data.summary.slaBreachedCount ?? 0}</strong><small>Quá hạn phản hồi hoặc xử lý</small></div>
          <div><span>Tồn đọng đang mở</span><strong>{data.summary.openBacklogCount ?? 0}</strong><small>OPEN / IN_PROGRESS / PENDING_USER</small></div>
          <div><span>Tạm dừng SLA TB</span><strong>{duration(data.summary.avgSlaPausedSeconds)}</strong><small>Thời gian chờ người dùng phản hồi</small></div>
        </div>
      </section>
      <div className="charts"><section className="panel"><h3>Số lượng Ticket theo ngày</h3><p>{viDate(start)} – {viDate(end)} · Dữ liệu MySQL</p><div className="chart">{data.daily.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={data.daily} margin={{top:20,right:15,bottom:10,left:-20}}><CartesianGrid vertical={false} stroke="var(--border-hairline)"/><XAxis dataKey="day" axisLine={false} tickLine={false}/><YAxis axisLine={false} tickLine={false}/><Tooltip/><Bar isAnimationActive={false} dataKey="count" name="Ticket" fill="var(--color-chart-bar)" radius={[3,3,0,0]} maxBarSize={42}/></BarChart></ResponsiveContainer> : <div className="empty">Không có ticket trong khoảng ngày này.</div>}</div><small>■ Số ticket được tạo trong ngày</small></section>
        <section className="panel"><h3>Phân bố Mức độ ưu tiên</h3><p>{data.summary.total} ticket trong khoảng ngày đã chọn</p><div className="pie-chart">{distribution.length ? <ResponsiveContainer width="100%" height="100%"><PieChart><Pie isAnimationActive={false} data={distribution} dataKey="value" strokeWidth={3} stroke="var(--bg-surface)">{distribution.map((item,index) => <Cell key={item.name} fill={colors[item.priority]}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer> : <div className="empty">Chưa có dữ liệu ưu tiên.</div>}</div><div className="legend">{distribution.map((item,index) => <div key={item.name}><span><i style={{background:colors[item.priority]}}/>{item.name}</span><span>{item.value} ticket</span><strong>{item.percent}%</strong></div>)}</div></section></div>
      <section className="panel category-report"><h3>Thời gian xử lý và tỷ lệ sự cố theo loại</h3><div className="incident-core-report"><div><span>MTTR sự cố</span><strong>{duration(data.summary.incidentMttrSeconds)}</strong><small>{data.summary.incidentMttrCount??0} sự cố có mốc giải quyết hợp lệ</small></div><div><span>Sự cố ghi nhận</span><strong>{data.summary.incidentTotal??0}</strong><small>INCIDENT tạo trong khoảng ngày đã chọn</small></div><div><span>Đã giải quyết / đóng</span><strong>{data.summary.incidentResolvedCount??0}</strong><small>Không gộp yêu cầu dịch vụ SERVICE_REQUEST</small></div></div><p>MTTR = trung bình thời gian từ tạo đến mốc giải quyết đầu tiên đã ghi. Tỷ lệ dưới đây = số sự cố trong danh mục / tổng sự cố trong khoảng ngày × 100; thời gian UTC.</p>{data.categories.length ? <div className="legend">{data.categories.map(item => <div key={item.category_id ?? 'none'}><span>{item.name}</span><span>{item.count} ticket</span><strong>{item.percent}%</strong></div>)}</div> : <p>Chưa có dữ liệu danh mục.</p>}</section>
      <section className="panel category-report service-analytics" aria-label="Chỉ số dịch vụ">
        <h3>Hiệu quả dịch vụ và tải hỗ trợ</h3><p>Chỉ số hoạt động theo ngày UTC đã chọn; tồn đọng theo snapshot lúc {data.serviceMetrics.workload.asOfUtc} UTC.</p>
        <div className="service-metric-grid">
          <article><span>Tự phục vụ đã xác nhận</span><strong>{data.serviceMetrics.selfService.percent==null?'Chưa có dữ liệu':`${data.serviceMetrics.selfService.percent}%`}</strong><small>{data.serviceMetrics.selfService.resolved} đã xử lý · {data.serviceMetrics.selfService.unresolved} cần thêm hỗ trợ · {data.serviceMetrics.selfService.notTried} chưa thử</small><details><summary>Công thức và nguồn</summary><p>{data.serviceMetrics.selfService.formula} Nguồn: {data.serviceMetrics.selfService.source}.</p></details></article>
          <article><span>Tri thức được tái sử dụng</span><strong>{data.serviceMetrics.knowledgeReuse.reuses}</strong><small>{data.serviceMetrics.knowledgeReuse.articles} bài khác nhau có lượt dùng</small><details><summary>Công thức và nguồn</summary><p>{data.serviceMetrics.knowledgeReuse.formula} Nguồn: {data.serviceMetrics.knowledgeReuse.source}.</p></details></article>
          <article><span>CSAT trung bình</span><strong>{data.serviceMetrics.csat.averageRating==null?'Chưa có dữ liệu':`${data.serviceMetrics.csat.averageRating}/5`}</strong><small>{data.serviceMetrics.csat.responses}/{data.serviceMetrics.csat.eligible} ticket đủ điều kiện có phản hồi · {data.serviceMetrics.csat.responsePercent==null?'chưa có tỷ lệ':`${data.serviceMetrics.csat.responsePercent}%`}</small><details><summary>Công thức và nguồn</summary><p>{data.serviceMetrics.csat.formula} Nguồn: {data.serviceMetrics.csat.source}.</p></details></article>
          <article><span>MTTR sự cố</span><strong>{duration(data.serviceMetrics.mttr.incidentSeconds)}</strong><small>{data.serviceMetrics.mttr.eligibleIncidents} INCIDENT đủ mốc thời gian</small><details><summary>Công thức và nguồn</summary><p>{data.serviceMetrics.mttr.formula} Nguồn: {data.serviceMetrics.mttr.source}.</p></details></article>
          <article><span>Tuân thủ SLA</span><strong>{data.serviceMetrics.sla.compliancePercent==null?'Chưa có dữ liệu':`${data.serviceMetrics.sla.compliancePercent}%`}</strong><small>{data.serviceMetrics.sla.compliant}/{data.serviceMetrics.sla.evaluated} ticket đã đóng đủ điều kiện</small><details><summary>Công thức và nguồn</summary><p>{data.serviceMetrics.sla.formula} Nguồn: {data.serviceMetrics.sla.source}.</p></details></article>
          <article><span>Ticket được mở lại</span><strong>{data.serviceMetrics.reopened.tickets}</strong><small>{data.serviceMetrics.reopened.events} lượt mở lại · theo ngày phát sinh sự kiện</small><details><summary>Công thức và nguồn</summary><p>{data.serviceMetrics.reopened.formula} Nguồn: {data.serviceMetrics.reopened.source}.</p></details></article>
          <article><span>Tín hiệu sự cố lặp theo đội/loại</span><strong>{data.serviceMetrics.incidentRecurrence.groupCount}</strong><small>{data.serviceMetrics.incidentRecurrence.reportedGroups.length} nhóm hiện và kỳ trước</small><details><summary>Giới hạn và công thức</summary><p>{data.serviceMetrics.incidentRecurrence.formula} Nguồn: {data.serviceMetrics.incidentRecurrence.source}. {data.serviceMetrics.incidentRecurrence.limitation}</p></details></article>
          <article><span>Tồn đọng hiện tại</span><strong>{data.serviceMetrics.workload.openTickets}</strong><small>{data.serviceMetrics.workload.unassigned} chưa giao · {data.serviceMetrics.workload.waitingForUser} chờ người dùng · {data.serviceMetrics.workload.pendingServiceApproval} chờ duyệt dịch vụ</small><details><summary>Công thức và nguồn</summary><p>{data.serviceMetrics.workload.formula} Nguồn: {data.serviceMetrics.workload.source}.</p></details></article>
        </div>
        <h4>Tồn đọng theo đội</h4><div className="service-workload-scroll"><table><thead><tr><th>Đội phụ trách</th><th>Đang mở</th><th>Chưa giao</th><th>Chờ người dùng</th><th>Chờ duyệt dịch vụ</th></tr></thead><tbody>{data.serviceMetrics.workload.teams.length?data.serviceMetrics.workload.teams.map(team=><tr key={team.unitId??'unassigned'}><td>{team.unitName}</td><td>{team.openTickets}</td><td>{team.unassigned}</td><td>{team.waitingForUser}</td><td>{team.pendingServiceApproval}</td></tr>):<tr><td colSpan="5">Chưa có ticket tồn đọng.</td></tr>}</tbody></table></div>{data.serviceMetrics.workload.hasMore&&<small>Đang hiển thị 20 đội có tồn đọng lớn nhất; tổng tồn đọng phía trên bao gồm toàn bộ đội.</small>}
        <h4>Tín hiệu báo cáo sự cố lặp</h4><div className="service-workload-scroll"><table><thead><tr><th>Danh mục</th><th>Đội hiện tại</th><th>Kỳ trước</th><th>Kỳ đang chọn</th></tr></thead><tbody>{data.serviceMetrics.incidentRecurrence.reportedGroups.length?data.serviceMetrics.incidentRecurrence.reportedGroups.map((group,index)=><tr key={`${group.category_id}-${group.unit_id}-${index}`}><td>{group.category_name}</td><td>{group.unit_name}</td><td>{group.previous_reports}</td><td>{group.current_reports}</td></tr>):<tr><td colSpan="4">Chưa có nhóm xuất hiện ở cả hai kỳ.</td></tr>}</tbody></table></div><p>{data.serviceMetrics.incidentRecurrence.limitation} Cần xác minh nguyên nhân qua Incident/Problem trước khi coi đây là sự cố lặp cùng gốc.</p>
      </section>
    </>}
  </>;
}
