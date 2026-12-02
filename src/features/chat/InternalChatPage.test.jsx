import { beforeAll, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import InternalChatPage from './InternalChatPage';

beforeAll(() => {
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
});

describe('InternalChatPage', () => {
  it('hides IT_INTERNAL channel tab for END_USER', () => {
    render(<InternalChatPage user={{ id: 3, role: 'END_USER', full_name: 'Sinh viên' }} preview={false} mutate={async () => ({})} />);
    expect(screen.getByRole('tab', { name: /Hỗ trợ/ })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /Nội bộ đội IT/ })).toBeNull();
  });

  it('allows IT_AGENT in preview mode to switch channels and send messages', async () => {
    render(<InternalChatPage user={{ id: 2, role: 'IT_AGENT', full_name: 'Kỹ thuật viên' }} preview mutate={async () => ({})} />);
    const internalTab = screen.getByRole('tab', { name: /Nội bộ đội IT/ });
    fireEvent.click(internalTab);
    expect(screen.getByText(/Switch B302 bị treo cổng uplink/)).toBeTruthy();

    const input = screen.getByLabelText('Nhập nội dung tin nhắn');
    fireEvent.change(input, { target: { value: 'Đã khởi động lại cổng uplink thành công' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(await screen.findByText('Đã khởi động lại cổng uplink thành công')).toBeTruthy();
  });
});
