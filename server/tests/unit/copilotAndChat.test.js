import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCopilotAskInput } from '../../src/validators/copilotValidator.js';
import { askGroundedCopilot, resetCopilotGuardsForTests } from '../../src/services/copilotService.js';
import {
  validateChatChannel,
  validateCreateChatMessageInput,
} from '../../src/validators/chatValidator.js';
import { assertChatChannelAccess } from '../../src/services/chatService.js';

test('Copilot validator rejects empty or >500-char prompts to prevent token farming', () => {
  assert.deepEqual(validateCopilotAskInput({ prompt: '  Wi-Fi phòng lab bị mất  ' }), {
    prompt: 'Wi-Fi phòng lab bị mất',
  });
  assert.throws(() => validateCopilotAskInput({ prompt: '   ' }), { statusCode: 400 });
  assert.throws(() => validateCopilotAskInput({ prompt: 'a'.repeat(501) }), {
    statusCode: 400,
    code: 'PROMPT_TOO_LONG',
  });
});

test('Copilot service caches repeated queries and falls back cleanly on error or quota limit', async () => {
  resetCopilotGuardsForTests();
  let calls = 0;
  const mockGemini = async ({ prompt }) => {
    calls += 1;
    return { enabled: true, answer: `AI tư vấn: ${prompt}`, source: 'gemini-grounded' };
  };

  const first = await askGroundedCopilot(
    { id: 10, role: 'END_USER' },
    { prompt: 'Không vào được LMS' },
    { geminiClient: mockGemini }
  );
  assert.equal(first.ai_answer, 'AI tư vấn: Không vào được LMS');
  assert.equal(first.ai_source, 'gemini-grounded');

  const second = await askGroundedCopilot(
    { id: 10, role: 'END_USER' },
    { prompt: 'không vào được lms' },
    { geminiClient: mockGemini }
  );
  assert.equal(second.ai_source, 'gemini-grounded-cached');
  assert.equal(calls, 1);

  const failing = await askGroundedCopilot(
    { id: 10, role: 'END_USER' },
    { prompt: 'Server sập toàn trường' },
    {
      geminiClient: async () => {
        throw new Error('Network timeout');
      },
    }
  );
  assert.equal(failing.ai_answer, null);
  assert.equal(failing.ai_source, 'rule-based-fallback');
  assert.ok(Array.isArray(failing.copilot_advice?.first_aid_steps));
});

test('Chat validators and RBAC isolate IT_INTERNAL channel from END_USER', () => {
  assert.equal(validateChatChannel('SUPPORT'), 'SUPPORT');
  assert.equal(validateChatChannel('IT_INTERNAL'), 'IT_INTERNAL');
  assert.throws(() => validateChatChannel('RANDOM'), { statusCode: 400 });

  const parsed = validateCreateChatMessageInput({
    channel: 'IT_INTERNAL',
    message: '  Đang kiểm tra switch tầng 3  ',
    recipient_id: '2',
  });
  assert.deepEqual(parsed, {
    channel: 'IT_INTERNAL',
    message: 'Đang kiểm tra switch tầng 3',
    recipient_id: 2,
    ticket_id: null,
  });

  assert.throws(() => assertChatChannelAccess({ id: 5, role: 'END_USER' }, 'IT_INTERNAL'), {
    statusCode: 403,
  });
  assert.doesNotThrow(() => assertChatChannelAccess({ id: 5, role: 'END_USER' }, 'SUPPORT'));
  assert.doesNotThrow(() => assertChatChannelAccess({ id: 2, role: 'IT_AGENT' }, 'IT_INTERNAL'));
});
