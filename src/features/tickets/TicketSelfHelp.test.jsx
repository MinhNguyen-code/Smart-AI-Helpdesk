import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import TicketSelfHelp from './TicketSelfHelp';

const fields = { title: 'Wi-Fi không kết nối', description: 'Mô tả chi tiết của người gửi' };

it('shows contextual steps locally and retains them if an opted-in request fails', async () => {
  const request = vi.fn().mockRejectedValue(new Error('Provider unavailable'));
  render(<TicketSelfHelp {...fields} request={request} />);
  const step = screen.getByText(/Kiểm tra Wi-Fi đã bật/);
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Gợi ý thêm với Gemini'));
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Đồng ý gửi tiêu đề tới Gemini'}));
  expect(await screen.findByText(/Gemini chưa trả về gợi ý/)).toBeTruthy();
  expect(screen.getByText(/Kiểm tra Wi-Fi đã bật/)).toBe(step);
});

it('sends only the title after opt-in and clearly shows returned Gemini guidance', async () => {
  const request = vi.fn().mockResolvedValue({ai_source:'gemini-grounded-cached',ai_answer:'Thử lại với mạng Wi-Fi đã được phép.'});
  const view = render(<TicketSelfHelp {...fields} request={request} />);
  fireEvent.click(screen.getByText('Gợi ý thêm với Gemini'));
  fireEvent.click(screen.getByRole('button',{name:'Đồng ý gửi tiêu đề tới Gemini'}));
  expect(await screen.findByRole('heading',{name:'Gợi ý từ Gemini'})).toBeTruthy();
  expect(request).toHaveBeenCalledWith('/copilot/ask','POST',{prompt:`Sự cố IT: ${fields.title}`,locale:'vi',use_ai:true});
  view.rerender(<TicketSelfHelp {...fields} title="Máy in báo kẹt giấy" request={request} />);
  expect(screen.queryByRole('heading',{name:'Gợi ý từ Gemini'})).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});
