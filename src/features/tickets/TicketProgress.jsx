import { statuses } from '../previewData';
import './ticket-simulation.css';

export default function TicketProgress({ status, fiveStates = false,role='END_USER' }) {
  const stages = Object.entries(fiveStates ? {OPEN: 'Mới tạo', IN_PROGRESS: 'Đang xử lý', PENDING_USER: role==='END_USER'?'Chờ bạn phản hồi':'Chờ người gửi', RESOLVED: 'Đã giải quyết', CLOSED: 'Đã đóng'} : statuses);
  const current = stages.findIndex(([value]) => value === status);
  if (current < 0) return null;

  return (
    <section className="ticket-progress" aria-label="Tiến độ xử lý ticket">
      <span className="ticket-progress-label">TIẾN ĐỘ XỬ LÝ</span>
      <ol className="ticket-progress-steps" style={{'--ticket-stages': stages.length}} aria-label="Trạng thái ticket">
        {stages.map(([value, label], index) => (
          <li className={index < current ? 'completed' : ''} key={value}
            aria-current={index === current ? 'step' : undefined}>
            <span className="step-marker" aria-hidden="true">{index + 1}</span>
            <span>{label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
