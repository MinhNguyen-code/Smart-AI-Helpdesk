import {beforeEach,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,waitFor} from '@testing-library/react';
import TicketWorkPanel from './TicketWorkPanel';
import TicketWorkflowActions from './TicketWorkflowActions';
import {apiClient} from '../../api/client';
vi.mock('../../api/client',()=>({apiClient:vi.fn()}));
const checks=[{key:'scope',label:'Đối chiếu thiết bị',stage:'diagnosis'},{key:'repair',label:'Ghi nhận khắc phục',stage:'action'},{key:'verify',label:'Thử lại kết nối',stage:'verification',required:true}];
const result=()=>({required:true,ticket_version:1,can_edit:true,template_key:'NETWORK',templates:{NETWORK:{name:'Mạng và Wi-Fi',checks}},record:null,readiness:{ready:false,missing:['Chưa lưu hồ sơ']},entries:[],has_more:false});
beforeEach(()=>{vi.resetAllMocks();});
it('keeps diagnostics across steps and failures, sends versions and no impersonated identity',async()=>{
 apiClient.mockImplementation(async(url,options)=>{if(options?.method==='PUT')throw new Error('Mạng tạm ngắt');return url==='/auth/csrf'?{csrfToken:'test-csrf'}:result();});
 render(<TicketWorkPanel ticket={{id:8,version:4,status:'IN_PROGRESS'}} user={{id:2,role:'IT_AGENT'}}/>);
 fireEvent.change(await screen.findByLabelText('Kết quả kiểm tra ban đầu'),{target:{value:'Quan sát: <script>alert(1)</script>'}});
 fireEvent.click(screen.getByRole('button',{name:'2. Khắc phục'}));fireEvent.change(screen.getByLabelText('Các bước khắc phục đã thực hiện'),{target:{value:'Đối chiếu cấu hình đúng.'}});
 fireEvent.click(screen.getByRole('button',{name:'Lưu hồ sơ xử lý'}));await screen.findByRole('alert');
 fireEvent.click(screen.getByRole('button',{name:'1. Chẩn đoán'}));expect(screen.getByLabelText('Kết quả kiểm tra ban đầu').value).toContain('<script>');
 const payload=JSON.parse(apiClient.mock.calls.find(([,options])=>options?.method==='PUT')[1].body);expect(payload.ticket_version).toBe(4);expect(payload.version).toBe(0);expect(payload.sender_id).toBeUndefined();expect(payload.role).toBeUndefined();expect(document.querySelector('.ticket-work script')).toBeNull();
 expect(apiClient.mock.calls.find(([,options])=>options?.method==='PUT')[1].headers['X-CSRF-Token']).toBe('test-csrf');
});
it('shows public handover without rendering internal work inputs or journal',async()=>{
 apiClient.mockResolvedValue({required:true,progress:{completed:5,total:5},published_summary:'Đã kiểm tra lại kết nối.'});
 render(<TicketWorkPanel ticket={{id:8,version:4,status:'RESOLVED'}} user={{id:3,role:'END_USER'}}/>);
 await screen.findByText('Đã kiểm tra lại kết nối.');expect(screen.queryByLabelText('Kết quả kiểm tra ban đầu')).toBeNull();expect(screen.queryByText(/Nhật ký công việc nội bộ/)).toBeNull();
});
it('lets a read-only technician inspect all stages of the saved record',async()=>{
 const value=result();value.can_edit=false;value.record={version:2,template_key:'NETWORK',diagnosis:'Đã khoanh vùng',actions_taken:'Đã khắc phục đúng cấu hình',verification:'Đã kiểm tra LMS',checks:checks.map(check=>({key:check.key,result:'DONE',note:''}))};
 apiClient.mockResolvedValue(value);render(<TicketWorkPanel ticket={{id:8,version:4,status:'RESOLVED'}} user={{id:2,role:'IT_AGENT'}}/>);
 await screen.findByLabelText('Kết quả kiểm tra ban đầu');fireEvent.click(screen.getByRole('button',{name:'3. Kiểm chứng'}));
 expect(screen.getByLabelText('Kết quả kiểm chứng sau xử lý').value).toBe('Đã kiểm tra LMS');expect(screen.getByLabelText('Kết quả kiểm chứng sau xử lý').matches(':disabled')).toBe(true);
});
it('disables resolution until the required work was saved ready',()=>{
 const view=render(<TicketWorkflowActions ticket={{allowed_actions:['resolve']}} agents={[]} userId={2} workState={{required:true,ready:false}}/>);
 expect(screen.getByRole('option',{name:'Ghi nhận đã xử lý'}).disabled).toBe(true);
 view.rerender(<TicketWorkflowActions ticket={{allowed_actions:['resolve']}} agents={[]} userId={2} workState={{required:true,ready:true,summary:'Hướng dẫn đã được kiểm chứng'}}/>);
 expect(screen.getByRole('option',{name:'Ghi nhận đã xử lý'}).disabled).toBe(false);
 fireEvent.change(screen.getByLabelText('Thao tác'),{target:{value:'resolve'}});expect(screen.getByLabelText('Tóm tắt kết quả xử lý').value).toBe('Hướng dẫn đã được kiểm chứng');
});
it('refreshes edit permission after starting the ticket and preserves unsaved notes on later refresh',async()=>{
 const initial=result();initial.can_edit=false;apiClient.mockResolvedValue(initial);
 const view=render(<TicketWorkPanel ticket={{id:8,version:1,status:'OPEN'}} user={{role:'IT_AGENT'}}/>);
 expect((await screen.findByLabelText('Kết quả kiểm tra ban đầu')).matches(':disabled')).toBe(true);
 apiClient.mockResolvedValue(result());view.rerender(<TicketWorkPanel ticket={{id:8,version:2,status:'IN_PROGRESS'}} user={{role:'IT_AGENT'}}/>);
 await waitFor(()=>expect(screen.getByLabelText('Kết quả kiểm tra ban đầu').matches(':disabled')).toBe(false));
 fireEvent.change(screen.getByLabelText('Kết quả kiểm tra ban đầu'),{target:{value:'Bản nháp đang kiểm tra'}});
 view.rerender(<TicketWorkPanel ticket={{id:8,version:3,status:'IN_PROGRESS'}} user={{role:'IT_AGENT'}}/>);
 await waitFor(()=>expect(apiClient).toHaveBeenCalledTimes(3));expect(screen.getByLabelText('Kết quả kiểm tra ban đầu').value).toBe('Bản nháp đang kiểm tra');
});
