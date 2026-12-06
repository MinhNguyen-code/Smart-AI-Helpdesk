import {beforeEach,describe,it,expect,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import App from '../../App';
import SupportPortal from '../portal/SupportPortal';
import TicketProgress from './TicketProgress';
import {apiClient} from '../../api/client';
vi.mock('../../api/client',()=>({apiClient:vi.fn()}));
beforeEach(()=>{vi.resetAllMocks();localStorage.clear();});
const row={id:12,ticket_code:'INC-12',title:'Wi-Fi cần hỗ trợ',reporter_id:3,reporter_name:'Người gửi',assignee_id:2,assignee_name:'Kỹ thuật viên',priority:'P3',status:'IN_PROGRESS',version:1,category_id:1,allowed_actions:[],created_at:'2026-12-03T01:00:00Z',updated_at:'2026-12-03T02:00:00Z'};
function session(role){apiClient.mockImplementation(async endpoint=>{
 if(endpoint==='/auth/me')return{user:{id:role==='END_USER'?3:1,role,full_name:'Minh An'}};
 if(endpoint==='/portal')return{counts:{OPEN:0,IN_PROGRESS:1,RESOLVED:1,CLOSED:2},recent:[row],updates:[],unread:0};
 if(endpoint.startsWith('/tickets/filter-options'))return{units:[]};
 if(endpoint.startsWith('/tickets'))return{items:[row],total:1,page:1,pageSize:30,statusCounts:{IN_PROGRESS:1},workflow:true};
 if(endpoint==='/categories')return[{id:1,name:'Mạng'}];if(endpoint==='/agents')return[];
 if(endpoint==='/notifications')return{items:[],unreadCount:0};return{};
});}
describe('Role-specific ticket information architecture',()=>{
 it('shows the actual waiting/closed state when the five-state workflow is enabled',()=>{
  const {container,rerender}=render(<TicketProgress status="CLOSED" fiveStates/>);
  expect(screen.getByRole('list',{name:'Trạng thái ticket'}).children).toHaveLength(5);
  expect(container.querySelector('[aria-current="step"]').textContent).toContain('Đã đóng');
  rerender(<TicketProgress status="OPEN"/>);
  expect(screen.getByRole('list',{name:'Trạng thái ticket'}).children).toHaveLength(3);
 });
 it('staff records are a data table and Kanban is a separate coordination surface',async()=>{
  session('ADMIN');const {container}=render(<MemoryRouter initialEntries={['/tickets']}><App/></MemoryRouter>);
  await screen.findByRole('heading',{name:'Hồ sơ ticket'});
  expect(await screen.findByRole('table',{name:'Hồ sơ ticket trong phạm vi được cấp quyền'})).toBeTruthy();
  expect(container.querySelector('.kanban')).toBeNull();
  fireEvent.click(within(screen.getByLabelText('Điều hướng chính')).getByRole('link',{name:'Kanban',exact:true}));
  await screen.findByRole('heading',{name:'Bảng Kanban Tương tác'});
  expect(screen.queryByRole('table',{name:'Hồ sơ ticket trong phạm vi được cấp quyền'})).toBeNull();
  expect(container.querySelector('.kanban')).toBeTruthy();expect(screen.getByText('Wi-Fi cần hỗ trợ')).toBeTruthy();
 });
 it('END_USER deep links cannot open operations or enable production preview; completed requests use a logical filter',async()=>{
  session('END_USER');render(<MemoryRouter initialEntries={['/kanban?preview=1&role=ADMIN']}><App/></MemoryRouter>);
  await screen.findByRole('heading',{name:/Bộ phận IT có thể giúp gì/});
  const nav=screen.getByLabelText('Điều hướng chính');expect(within(nav).queryByRole('link',{name:'Kanban',exact:true})).toBeNull();expect(within(nav).queryByText('Người dùng')).toBeNull();
  fireEvent.click(screen.getByRole('link',{name:'Đã giải quyết 3 Yêu cầu của bạn'}));
  await screen.findByRole('heading',{name:'Yêu cầu của tôi'});
  await waitFor(()=>expect(apiClient.mock.calls.some(([url])=>url.startsWith('/tickets?')&&url.includes('completed=true'))).toBe(true));
  expect(screen.queryByRole('table')).toBeNull();expect(screen.queryByRole('link',{name:'Xuất CSV'})).toBeNull();
 });
 it('opening a portal update marks the actual notification read before opening the ticket',async()=>{
  apiClient.mockResolvedValue({counts:{},recent:[],updates:[{id:9,ticket_id:12,title:'Phản hồi mới',message:'Ticket có cập nhật',is_read:false,created_at:'2026-12-03T02:00:00Z'}],unread:1});
  const mutate=vi.fn(async()=>({})),onOpenTicket=vi.fn();render(<MemoryRouter><SupportPortal user={{id:3,role:'END_USER',full_name:'Minh An'}} url={path=>path} mutate={mutate} onOpenTicket={onOpenTicket}/></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button',{name:/Phản hồi mới Ticket có cập nhật/}));
  await waitFor(()=>expect(mutate).toHaveBeenCalledWith('/notifications/9/read','PATCH',{}));expect(onOpenTicket).toHaveBeenCalledWith({id:12});
  expect(screen.queryByText('1 chưa đọc')).toBeNull();
 });
});
