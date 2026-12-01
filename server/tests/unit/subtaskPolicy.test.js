import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertParentCanResolveWithSubtasks,
  assertSubtaskStatusTransition,
  canCreateSubtask,
  canUpdateSubtask,
  presentSubtaskForReporter,
  proposeTicketSubtasks,
  summarizeSubtasks,
} from '../../src/policies/subtaskPolicy.js';
import { buildCopilotAdvice } from '../../src/policies/copilotPolicy.js';
import {
  validateCreateSubtaskInput,
  validateUpdateSubtaskInput,
} from '../../src/validators/subtaskValidator.js';

test('Subtask policy restricts creation to Admin or primary ticket handler/unit and prevents reporter self-handling', () => {
  const parent = { id: 10, reporter_id: 2, assignee_id: 5, owner_unit_id: 1, status: 'IN_PROGRESS' };
  assert.equal(canCreateSubtask({ id: 1, role: 'ADMIN' }, parent, false), true);
  assert.equal(canCreateSubtask({ id: 5, role: 'IT_AGENT' }, parent, false), true);
  assert.equal(canCreateSubtask({ id: 6, role: 'IT_AGENT' }, parent, true), true);
  assert.equal(canCreateSubtask({ id: 7, role: 'IT_AGENT' }, parent, false), false);
  assert.equal(canCreateSubtask({ id: 2, role: 'IT_AGENT' }, parent, true), false);
  assert.equal(canCreateSubtask({ id: 2, role: 'END_USER' }, parent, false), false);
  assert.equal(canCreateSubtask({ id: 1, role: 'ADMIN' }, { ...parent, status: 'RESOLVED' }, true), false);
});

test('Subtask update policy isolates cross-unit tasks and enforces sequential status transitions', () => {
  const parent = { id: 10, reporter_id: 2, assignee_id: 5, owner_unit_id: 1, status: 'IN_PROGRESS' };
  const assignedTask = { id: 100, ticket_id: 10, unit_id: 2, assignee_id: 8, status: 'OPEN' };
  const unassignedTask = { id: 101, ticket_id: 10, unit_id: 2, assignee_id: null, status: 'OPEN' };

  assert.equal(canUpdateSubtask({ id: 1, role: 'ADMIN' }, assignedTask, parent, false), true);
  assert.equal(canUpdateSubtask({ id: 8, role: 'IT_AGENT' }, assignedTask, parent, true), true);
  assert.equal(canUpdateSubtask({ id: 9, role: 'IT_AGENT' }, assignedTask, parent, true), false);
  assert.equal(canUpdateSubtask({ id: 9, role: 'IT_AGENT' }, unassignedTask, parent, true), true);
  assert.equal(canUpdateSubtask({ id: 5, role: 'IT_AGENT' }, unassignedTask, parent, false), false);

  assert.doesNotThrow(() => assertSubtaskStatusTransition('OPEN', 'IN_PROGRESS'));
  assert.doesNotThrow(() => assertSubtaskStatusTransition('IN_PROGRESS', 'RESOLVED'));
  assert.throws(() => assertSubtaskStatusTransition('OPEN', 'RESOLVED'), {
    statusCode: 409,
    code: 'INVALID_SUBTASK_TRANSITION',
  });
});

test('Parent resolution guard blocks unresolved child tasks and reporter projection strips internal details', () => {
  const tasks = [
    {
      id: 1,
      ticket_id: 10,
      unit_id: 2,
      unit_name: 'IT Mạng',
      unit_code: 'NETWORK',
      assignee_id: 8,
      assignee_name: 'Agent 8',
      title: 'Kiểm tra switch tầng 3',
      description: 'Internal port config note',
      status: 'RESOLVED',
      version: 2,
      resolved_at: '2026-12-01T00:00:00Z',
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    },
    {
      id: 2,
      ticket_id: 10,
      unit_id: 3,
      unit_name: 'Phần cứng / Tại chỗ',
      unit_code: 'HARDWARE_ONSITE',
      assignee_id: 9,
      assignee_name: 'Agent 9',
      title: 'Thay dây cáp phòng 302',
      description: 'Internal hardware note',
      status: 'IN_PROGRESS',
      version: 1,
      resolved_at: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    },
  ];

  assert.throws(() => assertParentCanResolveWithSubtasks(tasks), {
    statusCode: 409,
    code: 'OPEN_SUBTASKS_REMAIN',
  });
  assert.doesNotThrow(() =>
    assertParentCanResolveWithSubtasks(tasks.map(t => ({ ...t, status: 'RESOLVED' })))
  );

  assert.deepEqual(summarizeSubtasks(tasks), {
    total: 2,
    completed: 1,
    in_progress: 1,
    open: 0,
    all_completed: false,
  });

  const projected = presentSubtaskForReporter(tasks[0]);
  assert.equal(projected.description, undefined);
  assert.equal(projected.assignee_id, undefined);
  assert.equal(projected.assignee_name, undefined);
  assert.equal(projected.unit_name, 'IT Mạng');
  assert.equal(projected.status, 'RESOLVED');
});

test('Subtask validators enforce required unit, title, version, and valid status fields', () => {
  assert.deepEqual(
    validateCreateSubtaskInput({
      unit_id: 2,
      title: '  Cấu hình VLAN ',
      description: ' Chi tiết ',
      assignee_id: 5,
    }),
    { unit_id: 2, title: 'Cấu hình VLAN', description: 'Chi tiết', assignee_id: 5 }
  );
  assert.throws(() => validateCreateSubtaskInput({ unit_id: 0, title: 'Valid' }), {
    statusCode: 400,
    code: 'INVALID_INPUT',
  });
  assert.deepEqual(validateUpdateSubtaskInput('15', { version: 2, status: 'IN_PROGRESS' }), {
    taskId: 15,
    version: 2,
    status: 'IN_PROGRESS',
  });
  assert.throws(() => validateUpdateSubtaskInput('15', { version: 2 }), {
    statusCode: 400,
    code: 'INVALID_INPUT',
  });
});

test('proposeTicketSubtasks decomposes multi-unit incidents and ignores directly negated clauses', () => {
  const routes = [
    {
      unit_id: 1,
      unit_code: 'NETWORK',
      unit_name: 'IT Mạng',
      category_id: 10,
      unit_active: true,
      category_active: true,
      keywords: ['mất mạng', 'wifi', 'wi-fi', 'switch'],
    },
    {
      unit_id: 2,
      unit_code: 'APPLICATION_LMS',
      unit_name: 'Ứng dụng / LMS',
      category_id: 20,
      unit_active: true,
      category_active: true,
      keywords: ['lms', 'phần mềm'],
    },
    {
      unit_id: 3,
      unit_code: 'HARDWARE_ONSITE',
      unit_name: 'Phần cứng / Tại chỗ',
      category_id: 30,
      unit_active: true,
      category_active: true,
      keywords: ['máy in', 'bàn phím', 'hỏng màn hình'],
    },
    {
      unit_id: 4,
      unit_code: 'ACCOUNT_ACCESS',
      unit_name: 'Tài khoản / Quyền truy cập',
      category_id: 40,
      unit_active: true,
      category_active: true,
      keywords: ['mật khẩu', 'tài khoản'],
    },
  ];

  const proposed = proposeTicketSubtasks(
    {
      title: 'Phòng lab mất Wi-Fi và máy in không nhận lệnh',
      description: 'Tài khoản không bị khóa, LMS đã hết lỗi.',
    },
    routes
  );

  assert.equal(proposed.length, 2);
  assert.deepEqual(
    proposed.map(item => item.unit_code),
    ['NETWORK', 'HARDWARE_ONSITE']
  );
  assert.match(proposed[0].title, /^\[IT Mạng\] Xử lý:/);
  assert.match(proposed[1].title, /^\[Phần cứng \/ Tại chỗ\] Xử lý:/);
  assert.deepEqual(proposed[0].matched_keywords, ['wi-fi']);
  assert.deepEqual(proposed[1].matched_keywords, ['máy in']);
});

test('buildCopilotAdvice generates Vietnamese First-Aid runbooks and flags multi-unit auto-decomposition', () => {
  const multiAdvice = buildCopilotAdvice(
    {
      title: 'Phòng lab mất Wi-Fi và máy in không nhận lệnh',
      description: 'Cả phòng 302 bị ảnh hưởng',
      impact: 'department',
    },
    {
      priority: 'P2',
      sla_preview: { response_minutes: 30, resolution_minutes: 240 },
      routing_preview: { owner_unit_code: null, owner_unit_name: null, routing_status: 'REVIEW_REQUIRED' },
      proposed_subtasks: [
        { unit_id: 1, unit_code: 'NETWORK', unit_name: 'IT Mạng', title: '[IT Mạng] Xử lý: Phòng lab mất Wi-Fi' },
        {
          unit_id: 3,
          unit_code: 'HARDWARE_ONSITE',
          unit_name: 'Phần cứng / Tại chỗ',
          title: '[Phần cứng / Tại chỗ] Xử lý: máy in không nhận lệnh',
        },
      ],
    }
  );

  assert.equal(multiAdvice.can_auto_decompose, true);
  assert.ok(Array.isArray(multiAdvice.first_aid_steps));
  assert.ok(multiAdvice.first_aid_steps.length >= 2 && multiAdvice.first_aid_steps.length <= 3);
  assert.match(multiAdvice.summary_message, /P2/);
  assert.match(multiAdvice.summary_message, /30 phút/);
  assert.match(multiAdvice.summary_message, /IT Mạng/);

  const singleAdvice = buildCopilotAdvice(
    {
      title: 'Không đăng nhập được hệ thống LMS',
      description: 'Báo lỗi 500 khi vào lớp học',
      impact: 'individual',
    },
    {
      priority: 'P3',
      sla_preview: { response_minutes: 60, resolution_minutes: 480 },
      routing_preview: {
        owner_unit_code: 'APPLICATION_LMS',
        owner_unit_name: 'Ứng dụng / LMS',
        routing_status: 'ASSIGNED',
      },
      proposed_subtasks: [
        {
          unit_id: 2,
          unit_code: 'APPLICATION_LMS',
          unit_name: 'Ứng dụng / LMS',
          title: '[Ứng dụng / LMS] Xử lý: Không đăng nhập được hệ thống LMS',
        },
      ],
    }
  );

  assert.equal(singleAdvice.can_auto_decompose, false);
  assert.equal(singleAdvice.first_aid_steps.length, 3);
  assert.match(singleAdvice.summary_message, /Ứng dụng \/ LMS/);
});
