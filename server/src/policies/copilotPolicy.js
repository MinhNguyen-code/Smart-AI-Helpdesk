import { ROUTING_DEFAULTS } from '../constants/domainConstants.js';
import { normalizePhrase } from './ticketPolicy.js';

const UNIT_FIRST_AID_RUNBOOKS = Object.freeze({
  NETWORK: Object.freeze([
    'Kiểm tra đèn tín hiệu trên modem/switch hoặc thử ngắt và kết nối lại Wi-Fi (Forget & Reconnect).',
    'Kiểm tra đầu cáp mạng RJ45 tại máy trạm hoặc thử kết nối sang thiết bị khác cùng phòng để khoanh vùng.',
    'Ghi nhận rõ số phòng, tầng và số lượng máy bị mất mạng để nhóm IT Mạng kiểm tra port switch.',
  ]),
  APPLICATION_LMS: Object.freeze([
    'Thử mở hệ thống LMS bằng cửa sổ ẩn danh (Incognito) hoặc xóa bộ nhớ đệm (Cache & Cookies) trình duyệt.',
    'Kiểm tra kết nối Internet và chụp lại màn hình thông báo lỗi hoặc mã lỗi HTTP hiển thị.',
    'Cung cấp mã lớp học phần, tài khoản và thời điểm gặp lỗi để đội Ứng dụng / LMS tra cứu nhật ký hệ thống.',
  ]),
  HARDWARE_ONSITE: Object.freeze([
    'Kiểm tra nguồn điện, dây cáp USB/LAN của máy in hoặc thiết bị ngoại vi và khởi động lại thiết bị.',
    'Kiểm tra khay giấy, đèn cảnh báo kẹt giấy hoặc tình trạng mực in trên màn hình điều khiển máy in.',
    'Giữ nguyên hiện trạng thiết bị và ghi rõ vị trí phòng để kỹ thuật viên Phần cứng / Tại chỗ đến hỗ trợ.',
  ]),
  ACCOUNT_ACCESS: Object.freeze([
    'Kiểm tra phím Caps Lock và chế độ gõ tiếng Việt (Unikey) khi nhập mật khẩu hoặc tài khoản SSO.',
    'Thử sử dụng chức năng Quên mật khẩu (Self-Service Reset) nếu tài khoản đã liên kết email khôi phục.',
    'Ghi rõ mã cán bộ/sinh viên và phân hệ cần cấp quyền để bộ phận Tài khoản / Quyền truy cập xác minh.',
  ]),
});

const DEFAULT_FIRST_AID_STEPS = Object.freeze([
  'Khởi động lại ứng dụng hoặc thiết bị đang gặp sự cố và kiểm tra lại kết nối mạng cơ bản.',
  'Chụp ảnh màn hình thông báo lỗi hoặc hiện tượng bất thường để đính kèm vào yêu cầu hỗ trợ.',
  'Ghi rõ vị trí phòng/ban và phạm vi ảnh hưởng để bộ phận IT điều phối kỹ thuật viên phù hợp.',
]);

function inferUnitCodesFromText(title, description) {
  const normalized = ` ${normalizePhrase(`${title ?? ''} ${description ?? ''}`)} `;
  const codes = [];
  for (const unit of ROUTING_DEFAULTS) {
    const matched = unit.keywords.some(word => {
      const kw = normalizePhrase(word);
      return kw && normalized.includes(` ${kw} `);
    });
    if (matched) codes.push(unit.code);
  }
  return codes;
}

export function buildCopilotAdvice(
  { title = '', description = '', impact = 'individual' } = {},
  simulationResult = {}
) {
  const priority = simulationResult?.priority || (impact === 'organization' ? 'P1' : 'P3');
  const slaPreview = simulationResult?.sla_preview || null;
  const routingPreview = simulationResult?.routing_preview || null;
  const proposedSubtasks = Array.isArray(simulationResult?.proposed_subtasks)
    ? simulationResult.proposed_subtasks
    : [];

  const canAutoDecompose = proposedSubtasks.length >= 2;

  const detectedCodes = [];
  if (routingPreview?.owner_unit_code) {
    detectedCodes.push(routingPreview.owner_unit_code);
  }
  for (const task of proposedSubtasks) {
    if (task?.unit_code && !detectedCodes.includes(task.unit_code)) {
      detectedCodes.push(task.unit_code);
    }
  }
  if (detectedCodes.length === 0) {
    for (const code of inferUnitCodesFromText(title, description)) {
      if (!detectedCodes.includes(code)) detectedCodes.push(code);
    }
  }

  let firstAidSteps;
  if (detectedCodes.length >= 2) {
    const combined = [];
    for (const code of detectedCodes) {
      const runbook = UNIT_FIRST_AID_RUNBOOKS[code];
      if (runbook && runbook[0] && !combined.includes(runbook[0])) {
        combined.push(runbook[0]);
      }
      if (combined.length === 2) break;
    }
    const secondStepFromPrimary =
      UNIT_FIRST_AID_RUNBOOKS[detectedCodes[0]]?.[1] || DEFAULT_FIRST_AID_STEPS[1];
    if (combined.length < 3 && !combined.includes(secondStepFromPrimary)) {
      combined.push(secondStepFromPrimary);
    }
    firstAidSteps = combined.slice(0, 3);
  } else if (detectedCodes.length === 1 && UNIT_FIRST_AID_RUNBOOKS[detectedCodes[0]]) {
    firstAidSteps = [...UNIT_FIRST_AID_RUNBOOKS[detectedCodes[0]]];
  } else {
    firstAidSteps = [...DEFAULT_FIRST_AID_STEPS];
  }

  const responseMinutes = slaPreview?.response_minutes ?? null;
  const resolutionMinutes = slaPreview?.resolution_minutes ?? null;
  const slaText =
    responseMinutes && resolutionMinutes
      ? `SLA phản hồi ${responseMinutes} phút, xử lý ${resolutionMinutes} phút`
      : 'SLA tiêu chuẩn theo chính sách hiện hành';

  const primaryUnitName =
    routingPreview?.owner_unit_name ||
    proposedSubtasks[0]?.unit_name ||
    ROUTING_DEFAULTS.find(u => u.code === detectedCodes[0])?.name ||
    'Bộ phận Tiếp nhận & Điều phối IT';

  let summaryMessage;
  if (canAutoDecompose) {
    const unitNames = proposedSubtasks.map(t => t.unit_name || t.unit_code).join(' + ');
    summaryMessage = `Phân loại ${priority} (${slaText}). Phát hiện sự cố đa chuyên môn liên quan ${proposedSubtasks.length} đơn vị (${unitNames}); khuyến nghị tự động phân rã Subtasks đa đơn vị.`;
  } else {
    summaryMessage = `Phân loại ${priority} (${slaText}) — Đơn vị phụ trách chính: ${primaryUnitName}. Bạn có thể thử ${firstAidSteps.length} bước xử lý nhanh trước khi gửi ticket.`;
  }

  return {
    first_aid_steps: firstAidSteps,
    can_auto_decompose: canAutoDecompose,
    summary_message: summaryMessage,
  };
}
