import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import TicketSubtasksPanel from './TicketSubtasksPanel';
import SmartCopilotWidget from '../../components/SmartCopilotWidget';
import { apiClient } from '../../api/client';

vi.mock('../../api/client', () => ({ apiClient: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('TicketSubtasksPanel', () => {
  it('supports preview auto-decompose, manual creation, and status progression OPEN -> IN_PROGRESS -> RESOLVED', () => {
    render(
      <TicketSubtasksPanel
        ticket={{ id: 1024, title: 'Phòng lab mất Wi-Fi và máy in không nhận lệnh', status: 'OPEN' }}
        user={{ id: 1, role: 'ADMIN' }}
        preview
        busy={false}
      />
    );

    expect(screen.getByText('Nhiệm vụ phối hợp đa đơn vị (Subtasks)')).toBeTruthy();
    expect(screen.getByText('0 / 0 hoàn tất')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Tự động phân rã & Giao việc/i }));
    expect(screen.getByText('0 / 2 hoàn tất')).toBeTruthy();
    expect(screen.getAllByText(/IT Mạng \(NETWORK\)/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Phần cứng \/ Tại chỗ \(HARDWARE_ONSITE\)/).length).toBeGreaterThanOrEqual(2);

    // Advance first subtask OPEN -> IN_PROGRESS -> RESOLVED
    fireEvent.click(screen.getAllByRole('button', { name: /Tiếp nhận \(IN_PROGRESS\)/i })[0]);
    expect(screen.getByText('IN_PROGRESS')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Hoàn tất \(RESOLVED\)/i }));
    expect(screen.getByText('1 / 2 hoàn tất')).toBeTruthy();

    // Add manual subtask
    fireEvent.change(screen.getByLabelText('Đơn vị phối hợp'), { target: { value: 'APPLICATION_LMS' } });
    fireEvent.change(screen.getByLabelText('Tiêu đề nhiệm vụ phối hợp'), {
      target: { value: 'Kiểm tra log đăng nhập LMS' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Thêm nhiệm vụ/i }));
    expect(screen.getByText('Kiểm tra log đăng nhập LMS')).toBeTruthy();
    expect(screen.getByText('Chờ phân công')).toBeTruthy();
    expect(screen.getByText('1 / 3 hoàn tất')).toBeTruthy();
  });

  it('calls POST /tickets/:id/tasks/auto-decompose via apiClient in live mode', async () => {
    apiClient.mockImplementation(async (endpoint, options) => {
      if (endpoint === '/tickets/55/tasks' && !options?.method) {
        return { items: [], summary: { total: 0, completed: 0 } };
      }
      if (endpoint === '/tickets/55/tasks/auto-decompose' && options?.method === 'POST') {
        return {
          created_count: 2,
          items: [
            {
              id: 11,
              ticket_id: 55,
              unit_id: 1,
              unit_code: 'NETWORK',
              unit_name: 'IT Mạng',
              title: '[IT Mạng] Xử lý: mất Wi-Fi',
              assignee_name: 'KTV Mạng',
              status: 'OPEN',
              version: 1,
            },
            {
              id: 12,
              ticket_id: 55,
              unit_id: 3,
              unit_code: 'HARDWARE_ONSITE',
              unit_name: 'Phần cứng / Tại chỗ',
              title: '[Phần cứng / Tại chỗ] Xử lý: máy in',
              assignee_name: 'KTV Phần cứng',
              status: 'OPEN',
              version: 1,
            },
          ],
        };
      }
      return {};
    });

    render(
      <TicketSubtasksPanel
        ticket={{ id: 55, title: 'Mất Wi-Fi và máy in lỗi', status: 'OPEN' }}
        user={{ id: 2, role: 'IT_AGENT' }}
        preview={false}
        busy={false}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Tự động phân rã & Giao việc/i }));

    await waitFor(() =>
      expect(apiClient).toHaveBeenCalledWith(
        '/tickets/55/tasks/auto-decompose',
        expect.objectContaining({ method: 'POST' })
      )
    );
    expect(await screen.findByText('[IT Mạng] Xử lý: mất Wi-Fi')).toBeTruthy();
    expect(screen.getByText('KTV Phần cứng')).toBeTruthy();
  });
});

describe('SmartCopilotWidget', () => {
  it('simulates multi-unit incident via preset chip and navigates to /tickets/new', async () => {
    apiClient.mockResolvedValue({
      priority: 'P2',
      priority_evidence: { matched_keywords: ['wi-fi', 'máy in'] },
      sla_preview: { policy_active: true, response_minutes: 30, resolution_minutes: 240 },
      routing_preview: {
        enabled: true,
        owner_unit_code: 'NETWORK',
        owner_unit_name: 'IT Mạng',
      },
      proposed_subtasks: [
        {
          unit_id: 1,
          unit_code: 'NETWORK',
          unit_name: 'IT Mạng',
          title: '[IT Mạng] Xử lý: Phòng lab mất Wi-Fi',
        },
        {
          unit_id: 3,
          unit_code: 'HARDWARE_ONSITE',
          unit_name: 'Phần cứng / Tại chỗ',
          title: '[Phần cứng / Tại chỗ] Xử lý: máy in không nhận lệnh',
        },
      ],
      copilot_advice: {
        first_aid_steps: ['Kiểm tra modem/switch', 'Kiểm tra nguồn và cáp máy in'],
        can_auto_decompose: true,
        summary_message: 'Khuyến nghị phân rã 2 đơn vị.',
      },
    });

    render(
      <MemoryRouter initialEntries={['/kanban']}>
        <Routes>
          <Route path="/kanban" element={<SmartCopilotWidget preview={false} />} />
          <Route path="/tickets/new" element={<div>CREATE_TICKET_PAGE</div>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Trợ lý hỗ trợ IT' })
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Máy tính của tôi không kết nối được Wi-Fi' })
    );

    await waitFor(() =>
      expect(apiClient).toHaveBeenCalledWith(
        '/copilot/ask',
        expect.objectContaining({ method: 'POST' })
      )
    );

    await waitFor(()=>expect(screen.getByText(/Gemini chưa khả dụng/)).toBeTruthy());
    expect(screen.queryByText('Phân loại dự kiến: P2')).toBeNull();
    expect(screen.getByText(/Gemini chưa khả dụng/)).toBeTruthy();
    const posted = JSON.parse(apiClient.mock.calls.find(([endpoint]) => endpoint === '/copilot/ask')[1].body);
    expect(posted).not.toHaveProperty('role');

    fireEvent.click(screen.getByRole('button', { name: /Chuyển sang Tạo Ticket với nội dung này/i }));
    expect(await screen.findByText('CREATE_TICKET_PAGE')).toBeTruthy();
  });
});
