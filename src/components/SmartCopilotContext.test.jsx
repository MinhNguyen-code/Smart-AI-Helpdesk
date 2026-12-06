import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import SmartCopilotWidget from './SmartCopilotWidget';
import {apiClient} from '../api/client';
vi.mock('../api/client',()=>({apiClient:vi.fn()}));
const end={id:71,role:'END_USER'},agent={id:71,role:'IT_AGENT'};
const reply={ai_source:'context-rules',provider_status:'not-requested',ai_answer:'Wi-Fi: Chưa xác nhận',sources:[{kind:'SERVICE_STATUS',id:1,label:'Trạng thái Wi-Fi',href:'/service-status?service=1'}]};
const wrapper=element=><MemoryRouter><Routes><Route path="/" element={element}/><Route path="/service-status" element={<p>SERVICE_STATUS_PAGE</p>}/></Routes></MemoryRouter>;
beforeEach(()=>{apiClient.mockReset();apiClient.mockImplementation(async path=>path==='/auth/csrf'?{csrfToken:'synthetic'}:path==='/copilot/ask'?reply:{items:[]});});
afterEach(cleanup);
describe('B11 context choices and response privacy',()=>{
  it('keeps observed facts separate from suggested next steps when AI is unavailable',async()=>{
    apiClient.mockImplementation(async path=>path==='/auth/csrf'?{csrfToken:'synthetic'}:path==='/copilot/ask'?{...reply,ai_source:'knowledge-base-fallback',facts:['Dịch vụ: Chưa xác nhận'],guidance:['Đối chiếu mã lỗi trước khi thay đổi cấu hình.']}:{items:[]});
    render(wrapper(<SmartCopilotWidget embedded user={end}/>));fireEvent.change(screen.getByLabelText('Bạn cần hỗ trợ gì?'),{target:{value:'Wi-Fi đang lỗi'}});fireEvent.click(screen.getByRole('button',{name:'Nhận hướng dẫn'}));
    expect(await screen.findByText('Điều hệ thống đang ghi nhận')).toBeTruthy();expect(screen.getByText('Dịch vụ: Chưa xác nhận')).toBeTruthy();expect(screen.getByText('Bạn có thể làm tiếp')).toBeTruthy();expect(screen.getByText('Đối chiếu mã lỗi trước khi thay đổi cấu hình.')).toBeTruthy();
  });
  it('defaults to no provider and no private sources, links actual source to managed status',async()=>{
    render(wrapper(<SmartCopilotWidget embedded user={end} ticketId={31}/>));
    expect(screen.getByLabelText(/Dùng Gemini/).checked).toBe(false);
    fireEvent.change(screen.getByLabelText('Bạn cần hỗ trợ gì?'),{target:{value:'Wi-Fi đang lỗi'}});fireEvent.click(screen.getByRole('button',{name:'Nhận hướng dẫn'}));
    expect(await screen.findByText(/Dữ liệu thực và hướng dẫn từ quy tắc/)).toBeTruthy();
    const posted=JSON.parse(apiClient.mock.calls.find(([p])=>p==='/copilot/ask')[1].body);expect(posted).toEqual({prompt:'Wi-Fi đang lỗi',use_ai:false,ticket_id:31,include_assets:false});
    expect(screen.queryByLabelText('Hồ sơ xử lý nội bộ')).toBeNull();fireEvent.click(screen.getByRole('button',{name:'Trạng thái Wi-Fi'}));expect(await screen.findByText('SERVICE_STATUS_PAGE')).toBeTruthy();
  });
  it('sends only explicitly selected report/snapshot and affirmative provider consent',async()=>{
    apiClient.mockImplementation(async path=>path.startsWith('/copilot/context-options')?{items:[{id:'a'.repeat(32),category:'NETWORK',outcome:'UNRESOLVED',created_at:'2026-12-05T00:00:00Z'}]}:path==='/auth/csrf'?{csrfToken:'synthetic'}:reply);
    render(wrapper(<SmartCopilotWidget embedded user={agent} ticketId={31}/>));fireEvent.click(screen.getByText('Chọn dữ liệu hỗ trợ thêm'));
    const reports=await screen.findByLabelText('Báo cáo của bạn hoặc đã chia sẻ trong ticket');await waitFor(()=>expect(reports.options.length).toBe(2));fireEvent.change(reports,{target:{value:'a'.repeat(32)}});
    fireEvent.click(screen.getByLabelText('Cấu hình thiết bị đã chia sẻ'));fireEvent.click(screen.getByLabelText(/Dùng Gemini/));expect(screen.getByText(/sẽ được gửi cho Gemini/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Bạn cần hỗ trợ gì?'),{target:{value:'Tóm tắt ticket Wi-Fi'}});fireEvent.click(screen.getByRole('button',{name:'Nhận hướng dẫn'}));await screen.findByText(reply.ai_answer);
    const posted=JSON.parse(apiClient.mock.calls.find(([p])=>p==='/copilot/ask')[1].body);expect(posted).toMatchObject({use_ai:true,include_assets:true,include_work:false,include_investigations:false,diagnostic_session_id:'a'.repeat(32)});expect(posted).not.toHaveProperty('role');
  });
  it('clears staff ticket titles and discards an old in-flight answer on same-user demotion',async()=>{
    let deliver;const pending=new Promise(resolve=>deliver=resolve);let role='IT_AGENT';
    apiClient.mockImplementation(async path=>path.startsWith('/tickets?')?{items:role==='IT_AGENT'?[{id:31,ticket_code:'31',title:'PRIVATE STAFF TICKET'}]:[]}:path==='/copilot/ask'?pending:path==='/auth/csrf'?{csrfToken:'synthetic'}:{items:[]});
    const {rerender}=render(wrapper(<SmartCopilotWidget embedded user={agent}/>));expect(await screen.findByText(/PRIVATE STAFF TICKET/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Bạn cần hỗ trợ gì?'),{target:{value:'Tóm tắt ticket'}});fireEvent.click(screen.getByRole('button',{name:'Nhận hướng dẫn'}));await waitFor(()=>expect(apiClient.mock.calls.some(([p])=>p==='/copilot/ask')).toBe(true));
    role='END_USER';rerender(wrapper(<SmartCopilotWidget embedded user={end}/>));await waitFor(()=>expect(screen.queryByText(/PRIVATE STAFF TICKET/)).toBeNull());deliver({...reply,ai_answer:'OLD PRIVATE ANSWER'});await pending;
    await waitFor(()=>expect(screen.getByLabelText('Bạn cần hỗ trợ gì?').value).toBe(''));expect(screen.queryByText('OLD PRIVATE ANSWER')).toBeNull();expect(screen.getByLabelText(/Dùng Gemini/).checked).toBe(false);
  });
});
