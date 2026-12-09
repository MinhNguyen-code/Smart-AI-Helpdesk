import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, BarChart3, CheckCircle2, Clock3, Download, Info, ShieldAlert, Ticket } from 'lucide-react';
import ContextAdvice from '../../components/ContextAdvice';
import { apiClient } from '../../api/client';
import { priorities } from '../previewData';
import AdminOperations from './AdminOperations';
import './report.css';

const ReportCharts = lazy(() => import('./ReportCharts'));
const day = date => date.toISOString().slice(0, 10);
const viDate = value => value ? value.split('-').reverse().join('/') : '';
function duration(seconds) {
  if (seconds === null || seconds === undefined) return 'Chưa có dữ liệu';
  return seconds < 3600 ? `${Math.round(seconds / 60)} phút` : `${Math.round(seconds / 360) / 10} giờ`;
}
function recentDays(days) {
  const now = Date.now();
  return { start: day(new Date(now - (days - 1) * 86400000)), end: day(new Date(now)) };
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
export default function RealDashboard({ mutate, overview = false }) {
  const [range, setRange] = useState(() => recentDays(7));
  const [draft, setDraft] = useState(range);
  const [preset, setPreset] = useState(7);
  const [loaded, setLoaded] = useState(null);
  const data = loaded?.data;
  const { start, end } = loaded?.range ?? range;
  const [pending, setPending] = useState(true);
  function choosePreset(days) {
    setPreset(days);
    if (days) {
      const next = recentDays(days);
      setDraft(next);
      setRange(previous => previous.start === next.start && previous.end === next.end ? previous : next);
    }
  }
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [showExtras, setShowExtras] = useState(false);
  useEffect(() => {
    let active = true;
    setError(''); setPending(true);
    const query = `?startDate=${range.start}&endDate=${range.end}`;
    apiClient(`/analytics/report${query}`)
      .then(report => {
        if (!report?.summary || !Array.isArray(report.categories) || !Array.isArray(report.prioritiesData) || !report.serviceMetrics) {
          throw new Error('Dữ liệu báo cáo chưa đầy đủ. Vui lòng thử lại.');
        }
        if (active) setLoaded({ data: report, range });
      })
      .catch(failure => { if (active) setError(failure.message); })
      .finally(() => { if (active) setPending(false); });
    return () => { active = false; };
  }, [range, retry]);
  const topCategory = data?.categories.reduce((best, item) => !best || item.count > best.count ? item : best, null);
  const unclassified = data?.categories.find(item => item.category_id == null);
  const topTied = topCategory && data.categories.filter(item => item.count === topCategory.count).length > 1;
  const distribution = data?.prioritiesData.map(item => ({ priority:item.priority, name: `${item.priority} — ${priorities[item.priority]}`, value: item.count, percent: item.percent })) || [];
  const stages = data ? [
    { label: 'Mới', count: data.summary.incidentOpenCount, tone: 'new' },
    { label: 'Đang xử lý', count: data.summary.incidentInProgressCount, tone: 'working' },
    { label: 'Đã xong', count: data.summary.incidentResolvedCount, tone: 'done' },
  ] : [];
  const stageTotal = stages.reduce((sum, stage) => sum + (stage.count ?? 0), 0);
  if (overview) return <AdminOperations data={data} pending={pending} error={error} retry={() => setRetry(value => value + 1)} />;
  return <div className="performance-report">
    <header className="report-header">
      <div><h1>Báo cáo hiệu suất</h1><p>Theo dõi hiệu quả xử lý và cải thiện độ tin cậy dịch vụ IT.</p></div>
      <button type="button" className="button secondary csv-export-btn" disabled={!data || pending || !!error} onClick={() => exportDashboardCsv(start, end, data)}><Download size={16} aria-hidden="true"/>Xuất báo cáo CSV</button>
    </header>
    <div className="report-toolbar"><div role="group" aria-label="Kỳ báo cáo" className="report-presets">
      {[7, 30, 90, 0].map(days => <button type="button" key={days} aria-pressed={preset === days} onClick={() => choosePreset(days)}>{days ? days + ' ngày' : 'Tùy chỉnh'}</button>)}
    </div><span>{viDate(start)} – {viDate(end)} · UTC</span></div>
    {preset === 0 && <form className="date-filter report-custom" onSubmit={event => {event.preventDefault(); setRange({...draft});}}>
      <label>Từ ngày<input required type="date" value={draft.start} max={draft.end} onChange={event => setDraft({...draft, start:event.target.value})}/></label>
      <label>Đến ngày<input required type="date" value={draft.end} min={draft.start} onChange={event => setDraft({...draft, end:event.target.value})}/></label>
      <button className="button secondary" disabled={pending || (draft.start === range.start && draft.end === range.end)}>Áp dụng</button>
    </form>}
    {error && <div className="alert" role="alert">{error} {loaded && `Đang hiển thị kỳ đã tải: ${viDate(start)} – ${viDate(end)}.`} <button className="button secondary" onClick={() => setRetry(value => value + 1)}>Thử lại</button></div>}
    {pending && <div className="loading" role="status">Đang tải số liệu báo cáo…</div>}
    {data && <>
      <section className="report-core" aria-labelledby="core-report-title">
        <div className="report-section-heading"><h2 id="core-report-title">Hiệu quả xử lý sự cố</h2></div>
        <div className="report-metrics">
          <section className="report-metric"><div className="report-metric-label"><span>Thời gian xử lý trung bình</span><span className="report-icon"><Clock3 size={20} aria-hidden="true"/></span></div><strong className={data.summary.incidentMttrSeconds == null ? 'report-value-empty' : ''}>{duration(data.summary.incidentMttrSeconds)}</strong><small>MTTR sự cố · {data.summary.incidentMttrCount ?? 0} sự cố có mốc giải quyết hợp lệ</small></section>
          <section className="report-metric"><div className="report-metric-label"><span>Sự cố ghi nhận</span><span className="report-icon"><Ticket size={20} aria-hidden="true"/></span></div><strong>{data.summary.incidentTotal ?? 0}</strong><small>Sự cố (INCIDENT) tạo trong kỳ báo cáo</small></section>
          <section className="report-metric"><div className="report-metric-label"><span>Sự cố đã hoàn thành</span><span className="report-icon report-success"><CheckCircle2 size={20} aria-hidden="true"/></span></div><strong>{data.summary.incidentResolvedCount ?? 0}</strong><small>Sự cố tạo trong kỳ, hiện đã xử lý hoặc đóng</small></section>
          <section className={`report-metric ${(data.summary.slaBreachedCount ?? 0) > 0 ? 'report-metric-alert' : ''}`}><div className="report-metric-label"><span>Ticket vi phạm SLA</span><span className="report-icon"><ShieldAlert size={20} aria-hidden="true"/></span></div><strong>{data.summary.slaBreachedCount ?? 0}</strong><small>Ticket tạo trong kỳ bị quá hạn phản hồi hoặc xử lý</small><Link to="/tickets" state={{sla:'overdue'}}>Mở ticket đang quá hạn <ArrowUpRight size={15} aria-hidden="true"/></Link></section>
        </div>
        <div className="report-breakdown">
          <section className="report-card report-categories" aria-labelledby="report-categories-title">
            <div className="report-card-heading"><div><h3 id="report-categories-title">Phân bố sự cố theo loại</h3><p>Tỷ trọng trên {data.summary.incidentTotal ?? 0} sự cố trong kỳ</p></div><BarChart3 size={20} aria-hidden="true"/></div>
            {data.categories.length ? <ul className="report-category-list">{[...data.categories].sort((a,b) => b.count - a.count).map(item => (
              <li key={item.category_id ?? 'none'}><div className="report-category-label"><span>{item.name}</span><strong>{item.percent}% <small>· {item.count} sự cố</small></strong></div>
                <div className={item.category_id == null ? "report-bar report-neutral" : "report-bar"} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.percent} aria-label={`Tỷ lệ sự cố ${item.name}`}><span style={{width: `${Math.max(0, Math.min(100, item.percent))}%`}}/></div></li>
            ))}</ul> : <div className="report-empty"><BarChart3 size={28} aria-hidden="true"/><p>Chưa có sự cố trong khoảng ngày này.</p><small>Thử chọn khoảng thời gian khác.</small></div>}
          </section>
          <section className="report-card report-progress" aria-labelledby="report-progress-title">
            <div className="report-card-heading"><div><h3 id="report-progress-title">Tiến độ xử lý</h3><p>Trạng thái hiện tại của sự cố trong kỳ</p></div></div>
            {data.summary.incidentOpenCount != null ? <>
              <div className="report-progress-total"><strong>{data.summary.incidentResolvedCount ?? 0}<span> / {data.summary.incidentTotal ?? 0}</span></strong><span>sự cố đã xong</span></div>
              <div className="report-status-bar" aria-hidden="true">{stages.map(stage => <span key={stage.tone} className={`report-tone-${stage.tone}`} style={{width: `${stageTotal ? (stage.count ?? 0) / stageTotal * 100 : 0}%`}}/>)}</div>
              <ul className="report-stage-list" aria-label="Sự cố theo tiến độ">{stages.map(stage => <li key={stage.tone}><span><i className={`report-tone-${stage.tone}`} aria-hidden="true"/>{stage.label}</span><strong>{stage.count ?? 0} <small>{stageTotal ? (100 * stage.count / stageTotal).toLocaleString('vi-VN', {maximumFractionDigits:1}) + '%' : '—'}</small></strong></li>)}</ul>
            </> : <p className="report-empty">Chưa có dữ liệu tiến độ.</p>}
          </section>
        </div>
        <p className="report-method"><Info size={15} aria-hidden="true"/><span>MTTR tính từ lúc tạo đến lần giải quyết đầu tiên đã ghi nhận. Tỷ lệ dùng tổng INCIDENT trong kỳ làm mẫu số. Ngày tính theo UTC.</span></p>
        <div className="report-advice">
          <h3>Phân tích báo cáo và phòng ngừa sự cố</h3>
          <p className="report-source">Nhận định tự động từ số liệu trong kỳ</p>
          <ul className="report-insights">
            {data.summary.slaBreachedCount > 0 && <li><strong>{data.summary.slaBreachedCount} ticket vi phạm SLA</strong><span>Kiểm tra mốc phản hồi và giải quyết. Danh sách quá hạn hiện tại có thể khác số vi phạm trong kỳ.</span></li>}
            {topCategory && <li><strong>{topCategory.name} · {topCategory.percent}%</strong><span>{topCategory.count} sự cố, {topTied ? 'đồng hạng cao nhất' : 'nhiều nhất trong kỳ'}. Đối chiếu triệu chứng trước khi điều tra nguyên nhân chung.</span></li>}
            {unclassified?.count > 0 && <li><strong>{unclassified.count} sự cố chưa phân loại · {unclassified.percent}%</strong><span>Rà soát danh mục để báo cáo phản ánh đúng nhóm cần hỗ trợ.</span></li>}
            <li><strong>{data.summary.incidentMttrCount ? `MTTR ${duration(data.summary.incidentMttrSeconds)} · ${data.summary.incidentMttrCount} sự cố` : 'Chưa đủ dữ liệu tính MTTR'}</strong><span>{data.summary.incidentMttrCount > 0 ? (data.summary.incidentMttrCount < 5 ? 'Mẫu nhỏ, từng sự cố có thể ảnh hưởng nhiều đến trung bình. Mở rộng kỳ trước khi so sánh.' : 'Đối chiếu kỳ có phạm vi tương đương trước khi đánh giá tốc độ xử lý.') : 'Chọn kỳ có sự cố đã ghi nhận mốc giải quyết hợp lệ.'}</span></li>
          </ul>
          <ContextAdvice key={`${start}:${end}`} title="Phân tích sâu với AI"
            request={mutate} consent="Gemini nhận số liệu tổng hợp của kỳ đang xem. Kết quả là gợi ý để quản trị viên đối chiếu."
            payload={{report_start:start,report_end:end,prompt:'Phân tích MTTR sự cố, phân loại và SLA. Tách dữ kiện, giả thuyết và hành động đề xuất. Nêu giới hạn mẫu và không kết luận nguyên nhân gốc.'}} />
        </div>
      </section>
      <details className="core-disclosure report-details" onToggle={event=>setShowExtras(event.currentTarget.open)}><summary>Số liệu và biểu đồ bổ sung<span className="report-details-hint">Xu hướng theo ngày · Ưu tiên · Hiệu quả dịch vụ</span></summary>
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
      {showExtras && <Suspense fallback={<p role="status">Đang tải biểu đồ bổ sung…</p>}><ReportCharts data={data} distribution={distribution} startLabel={viDate(start)} endLabel={viDate(end)} /></Suspense>}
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
      </details>
    </>}
  </div>;
}
