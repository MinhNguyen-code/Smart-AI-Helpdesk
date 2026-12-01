import { routingError } from '../errors/AppError.js';
import { normalizePhrase } from '../policies/ticketPolicy.js';

function failRouting(status, code, message) {
  throw routingError(status, code, message);
}

export function validateRoutingSettingsVersion(settings, expected) {
  if (!Number.isSafeInteger(expected) || expected < 1) {
    failRouting(400, 'INVALID_INPUT', 'Thiếu phiên bản cấu hình.');
  }
  if (settings.version !== expected) {
    failRouting(409, 'STALE_VERSION', 'Cấu hình đã thay đổi; tải lại trước khi lưu.');
  }
}

export function validateRoutingSettingsInput(body) {
  if (
    !body ||
    typeof body.auto_assign !== 'boolean' ||
    !Number.isSafeInteger(body.max_open_per_agent) ||
    body.max_open_per_agent < 1 ||
    body.max_open_per_agent > 100 ||
    !Array.isArray(body.units) ||
    body.units.length > 20 ||
    !Array.isArray(body.routes) ||
    body.routes.length > 200
  ) {
    failRouting(400, 'INVALID_INPUT', 'Cấu hình phân tuyến không hợp lệ.');
  }
  const codes = new Set();
  let memberships = 0;
  for (const unit of body.units) {
    if (
      !unit ||
      !/^[A-Z][A-Z0-9_]{1,31}$/.test(unit.code || '') ||
      codes.has(unit.code) ||
      typeof unit.name !== 'string' ||
      !unit.name.trim() ||
      unit.name.length > 120 ||
      typeof unit.is_active !== 'boolean' ||
      !Array.isArray(unit.members)
    ) {
      failRouting(400, 'INVALID_INPUT', 'Thông tin nhóm không hợp lệ.');
    }
    codes.add(unit.code);
    const ids = new Set();
    for (const member of unit.members) {
      if (
        !member ||
        !Number.isSafeInteger(member.user_id) ||
        member.user_id < 1 ||
        ids.has(member.user_id) ||
        typeof member.is_available !== 'boolean'
      ) {
        failRouting(400, 'INVALID_INPUT', 'Thành viên nhóm không hợp lệ.');
      }
      ids.add(member.user_id);
      memberships++;
    }
  }
  if (memberships > 200) {
    failRouting(400, 'INVALID_INPUT', 'Tối đa 200 lượt thành viên trong cấu hình.');
  }
  const categories = new Set();
  for (const route of body.routes) {
    if (
      !route ||
      !Number.isSafeInteger(route.category_id) ||
      route.category_id < 1 ||
      categories.has(route.category_id) ||
      !codes.has(route.unit_code) ||
      !Array.isArray(route.keywords) ||
      route.keywords.length > 20 ||
      route.keywords.some(word => typeof word !== 'string' || !normalizePhrase(word) || word.length > 80)
    ) {
      failRouting(400, 'INVALID_INPUT', 'Ánh xạ danh mục không hợp lệ.');
    }
    categories.add(route.category_id);
  }
}

export function validateAvailabilityInput(user, body) {
  if (
    user.role !== 'IT_AGENT' ||
    !Number.isSafeInteger(body?.unit_id) ||
    typeof body.is_available !== 'boolean'
  ) {
    failRouting(403, 'AGENT_REQUIRED', 'Chỉ cập nhật trạng thái nhận việc của chính mình.');
  }
}

export function validateManualTicketRouteInput(idParam, body = {}) {
  const ticketId = Number(idParam);
  if (
    !Number.isSafeInteger(ticketId) ||
    ticketId < 1 ||
    !Number.isSafeInteger(body.unit_id) ||
    body.unit_id < 1 ||
    !Number.isSafeInteger(body.version) ||
    body.version < 1 ||
    typeof body.reason !== 'string' ||
    body.reason.trim().length < 3 ||
    body.reason.length > 1000 ||
    (body.assignee_id !== undefined &&
      body.assignee_id !== null &&
      (!Number.isSafeInteger(body.assignee_id) || body.assignee_id < 1))
  ) {
    failRouting(400, 'INVALID_INPUT', 'Chọn nhóm, phiên bản ticket và ghi lý do chuyển tuyến.');
  }
  return {
    ticketId,
    unit_id: body.unit_id,
    version: body.version,
    reason: body.reason.trim(),
    assignee_id: body.assignee_id,
  };
}
