import { describe,expect,it,vi } from 'vitest';
import { fireEvent,render,screen } from '@testing-library/react';
import InternalChatPage from './InternalChatPage';
describe('Scoped communication workspace',()=>{
 it('END_USER sees own ticket support only, with no team channel, directory or generic room',()=>{
  render(<InternalChatPage user={{id:3,role:'END_USER',full_name:'Minh An'}} preview mutate={vi.fn()}/>);
  expect(screen.getByRole('heading',{name:'Trao đổi với IT'})).toBeTruthy();
  expect(screen.queryByRole('tab',{name:/IT Mạng/})).toBeNull();
  expect(screen.queryByRole('heading',{name:'Tin nhắn trực tiếp'})).toBeNull();
  expect(screen.getByRole('tab',{name:/INC-1024/})).toBeTruthy();
 });
 it('staff can switch team/ticket conversations and keep drafts isolated; Enter sends text',async()=>{
  render(<InternalChatPage user={{id:2,role:'IT_AGENT',full_name:'Kỹ thuật viên'}} preview mutate={vi.fn()}/>);
  fireEvent.click(screen.getByRole('tab',{name:/IT Mạng/}));
  expect(screen.getByText(/Nhờ đội cập nhật/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Nhập nội dung tin nhắn'),{target:{value:'Private draft for my team'}});
  fireEvent.click(screen.getByRole('tab',{name:/INC-1024/}));
  expect(screen.getByLabelText('Nhập nội dung tin nhắn').value).toBe('');
  fireEvent.click(screen.getByRole('tab',{name:/IT Mạng/}));
  expect(screen.getByLabelText('Nhập nội dung tin nhắn').value).toBe('Private draft for my team');
  fireEvent.keyDown(screen.getByLabelText('Nhập nội dung tin nhắn'),{key:'Enter'});
  expect(await screen.findByText('Private draft for my team')).toBeTruthy();
  expect(screen.getByLabelText('Nhập nội dung tin nhắn').value).toBe('');
 });
});
