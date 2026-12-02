import { fail } from '../errors/AppError.js';

export function validateCopilotAskInput(body = {}) {
  const prompt = body.prompt;
  if (typeof prompt !== 'string' || !prompt.trim()) {
    fail(400, 'Vui lòng nhập nội dung câu hỏi hoặc mô tả sự cố.', 'INVALID_INPUT');
  }
  const trimmed = prompt.trim();
  if (trimmed.length > 500) {
    fail(400, 'Nội dung hỏi AI tối đa 500 ký tự để tối ưu tài nguyên.', 'PROMPT_TOO_LONG');
  }
  return { prompt: trimmed };
}
