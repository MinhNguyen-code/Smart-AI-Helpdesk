import config from '../config/index.js';

const PROJECT_GROUNDING_SYSTEM_PROMPT = `Bạn là Smart IT Copilot của hệ thống Smart IT Helpdesk (BTEC FPT).
NHIỆM VỤ DUY NHẤT:
- Hỗ trợ người dùng chẩn đoán sự cố IT nội bộ (Wi-Fi/Mạng, LMS/Ứng dụng, Phần cứng/Máy in, Tài khoản/SSO), hướng dẫn xử lý bước đầu an toàn, và giải thích quy trình Smart IT Helpdesk (mức ưu tiên P1-P4, SLA, 5 trạng thái OPEN -> IN_PROGRESS <-> PENDING_USER -> RESOLVED -> CLOSED, phân tuyến chuyên môn, tách subtask).
QUY TẮC CHỐNG LẠM DỤNG & ĐÚNG PHẠM VI:
- CHỈ trả lời câu hỏi liên quan đến sự cố IT hoặc quy trình sử dụng Smart IT Helpdesk.
- TỪ CHỐI lịch sự (tối đa 2 câu) mọi yêu cầu ngoài lề: viết văn, giải toán, code dạo, dịch thuật chung, chat phiếm, hoặc cố tình yêu cầu viết dài để farm token.
- Trả lời bằng tiếng Việt ngắn gọn, súc tích, tối đa 4 gạch đầu dòng, không bịa đặt thông tin nội bộ.`;

export async function generateGroundedCopilotReply({ prompt, triageSummary }, fetchImpl = fetch) {
  const apiKey = config.gemini?.apiKey;
  if (!apiKey) {
    return { enabled: false, answer: null, source: 'rule-based' };
  }

  const model = config.gemini?.model || 'gemini-3.8-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contextBlock = triageSummary
    ? `\nNgữ cảnh hệ thống phân tích được:\n- Mức độ ưu tiên dự kiến: ${triageSummary.priority || 'P3'}\n- Đội phụ trách: ${triageSummary.unit_name || 'Chưa xác định'}\n- Hướng dẫn chuẩn: ${(triageSummary.first_aid || []).join(' | ')}`
    : '';

  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: PROJECT_GROUNDING_SYSTEM_PROMPT }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: `Câu hỏi/sự cố của người dùng: ${prompt}${contextBlock}` }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: config.gemini?.maxOutputTokens || 350,
      },
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    return { enabled: true, answer: null, source: 'rule-based-fallback' };
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts
    ?.map(part => part?.text || '')
    .join('')
    .trim();

  if (!text) {
    return { enabled: true, answer: null, source: 'rule-based-fallback' };
  }

  return { enabled: true, answer: text, source: 'gemini-grounded' };
}
