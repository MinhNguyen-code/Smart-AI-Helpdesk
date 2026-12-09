import { fail } from '../errors/AppError.js';
import { resolveDateRange } from '../utils/dateRange.js';

export function validateCopilotAskInput(body = {}) {
  if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'Invalid Copilot input','INVALID_INPUT');
  if (Object.keys(body).some(key => !['prompt','ticket_id','locale','diagnostic_session_id','include_assets','include_work','include_investigations','use_ai','report_start','report_end'].includes(key))) fail(400, 'Unsupported Copilot field', 'INVALID_INPUT');
  const prompt = body.prompt;
  if (typeof prompt !== 'string' || !prompt.trim()) {
    fail(400, 'Vui lòng nhập nội dung câu hỏi hoặc mô tả sự cố.', 'INVALID_INPUT');
  }
  const trimmed = prompt.trim();
  if (trimmed.length > 500) {
    fail(400, 'Nội dung hỏi AI tối đa 500 ký tự để tối ưu tài nguyên.', 'PROMPT_TOO_LONG');
  }
  const extra = {};
  if (body.report_start !== undefined || body.report_end !== undefined) {
    if (typeof body.report_start !== 'string' || !body.report_start || typeof body.report_end !== 'string' || !body.report_end || body.ticket_id !== undefined) {
      fail(400, 'Chọn đủ hai ngày cho báo cáo.', 'INVALID_INPUT');
    }
    resolveDateRange({ startDate: body.report_start, endDate: body.report_end });
    extra.report_start = body.report_start;
    extra.report_end = body.report_end;
  }
  for(const key of ['include_assets','include_work','include_investigations','use_ai'])if(body[key]!==undefined){if(typeof body[key]!=='boolean')fail(400,'Invalid context consent','INVALID_INPUT');extra[key]=body[key];}
  if(['include_assets','include_work','include_investigations'].some(key=>body[key])&&!body.ticket_id)fail(400,'Chọn ticket trước khi chọn nguồn nội bộ.','INVALID_INPUT');
  if(body.diagnostic_session_id!==undefined){if(typeof body.diagnostic_session_id!=='string'||!(/^[a-f0-9]{32}$/).test(body.diagnostic_session_id))fail(400,'Invalid diagnostic context','INVALID_INPUT');extra.diagnostic_session_id=body.diagnostic_session_id;}
  if (body.ticket_id !== undefined) {
    if (!Number.isSafeInteger(body.ticket_id) || body.ticket_id < 1) fail(400, 'Invalid ticket context', 'INVALID_INPUT');
    extra.ticket_id = body.ticket_id;
  }
  if (body.locale !== undefined) {
    if (!['vi', 'en'].includes(body.locale)) fail(400, 'Unsupported language', 'INVALID_INPUT');
    extra.locale = body.locale;
  }
  return { prompt: trimmed, ...extra };
}
