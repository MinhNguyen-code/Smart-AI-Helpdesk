import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {ThemeProvider,ThemeToggle} from './ThemeProvider';
import InternalChatPage from '../features/chat/InternalChatPage';
beforeEach(()=>{localStorage.clear();delete document.documentElement.dataset.theme;});
afterEach(()=>{cleanup();localStorage.clear();delete document.documentElement.dataset.theme;vi.restoreAllMocks();});
describe('Whole-application theme',()=>{
 it('defaults to light, synchronizes chat with the page and retains dark after remount',async()=>{
  localStorage.setItem('sihdesk.chat.theme','dark');
  const view=()=> <MemoryRouter><ThemeProvider><ThemeToggle/><InternalChatPage preview user={{id:1,role:'ADMIN',full_name:'Synthetic Admin'}}/></ThemeProvider></MemoryRouter>;
  const rendered=render(view());expect(document.documentElement.dataset.theme).toBe('light');
  expect(screen.queryByRole('button',{name:'Đổi giao diện hội thoại'})).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Chuyển sang giao diện tối'}));
  expect(document.documentElement.dataset.theme).toBe('dark');expect(rendered.container.querySelector('.messenger-page').dataset.chatTheme).toBe('dark');
  expect(localStorage.getItem('sihdesk.theme')).toBe('dark');rendered.unmount();
  render(view());expect(document.documentElement.dataset.theme).toBe('dark');expect(screen.getByRole('button',{name:'Chuyển sang giao diện sáng'})).toBeTruthy();
 });
 it('follows another tab preference and remains usable when storage is unavailable',()=>{
  render(<ThemeProvider><ThemeToggle/></ThemeProvider>);
  fireEvent(window,new StorageEvent('storage',{key:'sihdesk.theme',newValue:'dark'}));expect(document.documentElement.dataset.theme).toBe('dark');
  vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('Storage unavailable');});
  fireEvent.click(screen.getByRole('button',{name:'Chuyển sang giao diện sáng'}));expect(document.documentElement.dataset.theme).toBe('light');
 });
});
