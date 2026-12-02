import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { apiClient } from '../../api/client';
import { priorities } from '../previewData';

const colors = ['var(--color-chart-1)', 'var(--color-chart-2)', 'var(--color-chart-3)', 'var(--color-chart-4)'];
const day = date => date.toISOString().slice(0, 10);
const viDate = value => value ? value.split('-').reverse().join('/') : '';
function duration(seconds) {
  if (seconds === null || seconds === undefined) return 'Chưa có dữ liệu';
  return seconds < 3600 ? `${Math.round(seconds / 60)} phút` : `${Math.round(seconds / 360) / 10} giờ`;
}
function csvCell(value) {
  const text = String(value ?? '');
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
    ['Tuan thu SLA (%)', data.summary.slaCompliancePercent ?? 'N/A', `${data.summary.slaCompliant}/${data.summary.slaEvaluated}`],
    ['Vi pham SLA', data.summary.slaBreachedCount ?? 0, ''],
    ['Tam dung SLA TB (giay)', data.summary.avgSlaPausedSeconds ?? 'N/A', ''],
    [],
    ['Muc do uu tien', 'So luong', 'Ty le (%)'],
    ...(data.prioritiesData || []).map(item => [item.priority, item.count, item.percent]),
    [],
    ['Danh muc su co', 'So luong', 'Ty le (%)'],
    ...(data.categories || []).map(item => [item.name, item.count, item.percent]),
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
    Promise.all([
      ...['summary', 'daily', 'priorities', 'categories'].map(name => apiClient(`/analytics/${name}${query}`)),
      apiClient('/analytics/hotspots?windowMinutes=60&minTicketCount=3').catch(() => null),
    ])
      .then(([summary, daily, prioritiesData, categories, hotspots]) => {
        if (active) setData({ summary, daily, prioritiesData, categories, hotspots });
      })
      .catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [start, end, retry]);
  const distribution = data?.prioritiesData.map(item => ({ name: `${item.priority} — ${priorities[item.priority]}`, value: item.count, percent: item.percent })) || [];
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
      ['Xử lý TB — MTTR', duration(data.summary.mttrSeconds), 'Ticket đã giải quyết'],
      ['Tuân thủ SLA', data.summary.slaCompliancePercent === null ? 'Chưa có dữ liệu' : `${data.summary.slaCompliancePercent}%`, `${data.summary.slaCompliant}/${data.summary.slaEvaluated} ticket đã giải quyết đạt cả hai hạn`],
    ].map(([label, value, note], index) => <section className="panel" key={label}><span>{label}</span><strong className={index === 3 ? 'good' : ''}>{value}</strong><small>{note}</small></section>)}</div>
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
      <div className="charts"><section className="panel"><h3>Số lượng Ticket theo ngày</h3><p>{viDate(start)} – {viDate(end)} · Dữ liệu MySQL</p><div className="chart">{data.daily.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={data.daily} margin={{top:20,right:15,bottom:10,left:-20}}><CartesianGrid vertical={false} stroke="#eeeeef"/><XAxis dataKey="day" axisLine={false} tickLine={false}/><YAxis axisLine={false} tickLine={false}/><Tooltip/><Bar isAnimationActive={false} dataKey="count" name="Ticket" fill="var(--color-chart-bar)" radius={[3,3,0,0]} maxBarSize={42}/></BarChart></ResponsiveContainer> : <div className="empty">Không có ticket trong khoảng ngày này.</div>}</div><small>■ Số ticket được tạo trong ngày</small></section>
        <section className="panel"><h3>Phân bố Mức độ ưu tiên</h3><p>{data.summary.total} ticket trong khoảng ngày đã chọn</p><div className="pie-chart">{distribution.length ? <ResponsiveContainer width="100%" height="100%"><PieChart><Pie isAnimationActive={false} data={distribution} dataKey="value" strokeWidth={3} stroke="#fff">{distribution.map((item,index) => <Cell key={item.name} fill={colors[index % colors.length]}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer> : <div className="empty">Chưa có dữ liệu ưu tiên.</div>}</div><div className="legend">{distribution.map((item,index) => <div key={item.name}><span><i style={{background:colors[index % colors.length]}}/>{item.name}</span><span>{item.value} ticket</span><strong>{item.percent}%</strong></div>)}</div></section></div>
      <section className="panel category-report"><h3>Danh mục sự cố</h3>{data.categories.length ? <div className="legend">{data.categories.map(item => <div key={item.category_id ?? 'none'}><span>{item.name}</span><span>{item.count} ticket</span><strong>{item.percent}%</strong></div>)}</div> : <p>Chưa có dữ liệu danh mục.</p>}</section>
    </>}
  </>;
}
