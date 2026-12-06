import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AccessPendingPage from './AccessPendingPage';
import UsersPage from '../users/UsersPage';
import SmartCopilotWidget from '../../components/SmartCopilotWidget';
import InternalChatPage from '../chat/InternalChatPage';
import { apiClient } from '../../api/client';
vi.mock('../../api/client', () => ({ apiClient: vi.fn() }));
beforeEach(() => { vi.resetAllMocks(); });
describe('account privacy and onboarding UI', () => {
  it('pending page only queries own request status, supports approval refresh without internal navigation', async () => {
    apiClient.mockResolvedValueOnce({ status: 'PENDING_APPROVAL' }).mockResolvedValue({ status: 'APPROVED' });
    render(<MemoryRouter><AccessPendingPage/></MemoryRouter>);
    await screen.findByRole('button', { name: 'Kiểm tra lại' });
    expect(screen.getByRole('heading', { name: 'Đang chờ phê duyệt' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra lại' }));
    expect(await screen.findByRole('heading', { name: 'Yêu cầu đã được duyệt' })).toBeTruthy();
    expect(apiClient.mock.calls.every(([url]) => url === '/auth/access-status')).toBe(true);
    expect(screen.queryByRole('link', { name: 'Ticket' })).toBeNull();
  });
  it('ADMIN email starts masked and explicit reveal works; new approval cannot select a role', async () => {
    const person = { id: 7, email: 'private@example.com', full_name: 'Lan', role: 'END_USER', is_active: true };
    apiClient.mockImplementation(async url => url === '/users' ? [person] : [{ id: 9, email: 'new@example.com', full_name: 'New member', status: 'PENDING_APPROVAL', version: 3 }]);
    const mutate = vi.fn(async () => ({}));
    render(<UsersPage mutate={mutate} selfId={1}/>);
    await screen.findByText('Lan');
    expect(screen.queryByText('private@example.com')).toBeNull();
    expect(screen.getByText('p•••@example.com')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Xem email Lan' }));
    expect(screen.getByText('private@example.com')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Duyệt END_USER' }));
    await waitFor(() => expect(mutate).toHaveBeenCalledWith('/users/access-requests/9/decision', 'POST', { decision: 'APPROVE', version: 3 }));
  });
});
describe('chat resilience', () => {
  it('preserves draft on failure, reuses idempotency key on retry, renders XSS as plain text', async () => {
    const room = { id:7,key:'conversation:7',kind:'TICKET_SUPPORT',name:'INC-7 · Lan',ticket_id:7,ticket_title:'Wi-Fi issue',role:'IT_AGENT',can_send:true,unread:0 };
    apiClient.mockImplementation(async url => url === '/chat/conversations' ? {items:[room],suggested:[]} : url.endsWith('/messages') ? {items:[],has_more:false} : room);
    const mutate = vi.fn().mockRejectedValueOnce(new Error('Offline')).mockImplementation(async (url, method, body) => ({ id: 1, sender_id: 3, sender_name: 'Lan', message: body.message, created_at: new Date().toISOString() }));
    const { container } = render(<InternalChatPage user={{ id: 3, role: 'END_USER' }} mutate={mutate}/>);
    await waitFor(() => expect(screen.queryByText('Đang tải hội thoại…')).toBeNull());
    fireEvent.click(screen.getByRole('tab',{name:/INC-7/}));
    await waitFor(()=>expect(screen.queryByText('Đang tải tin nhắn…')).toBeNull());
    const input = screen.getByLabelText('Nhập nội dung tin nhắn');
    fireEvent.change(input, { target: { value: '<img src=x onerror=alert(1)>\nSecond line' } });
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });
    expect(mutate).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter' });
    await screen.findByText(/Offline/); expect(input.value).toContain('<img');
    fireEvent.click(screen.getByRole('button', { name: 'Thử gửi lại tin nhắn' }));
    await waitFor(() => expect(input.value).toBe(''));
    expect(mutate.mock.calls[0][2].client_message_id).toEqual(mutate.mock.calls[1][2].client_message_id);
    expect(container.querySelector('img')).toBeNull(); expect(container.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});
describe('Copilot truthful fallback', () => {
  it('shows role and actual fallback source, sends ticket ID without role, preserves failed question', async () => {
    apiClient.mockImplementation(async url => url === '/auth/csrf' ? { csrfToken: 'test-token' } : { ai_answer: 'Kiểm tra mã lỗi.', ai_source: 'knowledge-base-fallback', provider_status: 'region-unsupported' });
    render(<MemoryRouter><SmartCopilotWidget user={{ id: 2, role: 'IT_AGENT' }} ticketId={55}/></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Smart IT Copilot' }));
    expect(screen.getByText(/Trợ lý kỹ thuật viên/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tóm tắt ticket và gợi ý phản hồi' }));
    expect(await screen.findByText('Kiểm tra mã lỗi.')).toBeTruthy();
    expect(screen.getByText(/Gemini chưa khả dụng/)).toBeTruthy();
    const call = apiClient.mock.calls.find(([url]) => url === '/copilot/ask');
    expect(JSON.parse(call[1].body)).toEqual({ prompt:'Tóm tắt ticket và gợi ý phản hồi',ticket_id:55,use_ai:false,include_assets:false,include_work:false,include_investigations:false });
    apiClient.mockRejectedValueOnce(new Error('Offline'));
    fireEvent.click(screen.getByRole('button', { name: 'Nhận hướng dẫn' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Offline');
    expect(screen.getByLabelText('Bạn cần hỗ trợ gì?').value).toContain('Tóm tắt');
  });
});
