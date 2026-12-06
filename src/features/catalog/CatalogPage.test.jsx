import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach,expect,it,vi} from 'vitest';
import CatalogPage from './CatalogPage';
import ServiceTicketPanel from './ServiceTicketPanel';
import {ToolboxSessionProvider} from '../../components/ToolboxSessionProvider';
import {apiClient} from '../../api/client';
vi.mock('../../api/client',()=>({apiClient:vi.fn()}));
const service={id:7,name:'Cấp quyền ứng dụng',description:'IT kiểm tra nhu cầu trước khi thực hiện.',conditions:'Không gửi mật khẩu hoặc OTP.',category_id:1,category_name:'Tài khoản',owner_unit_id:null,owner_unit_name:null,approval_required:true,sla_priority:'P3',is_active:true,version:1,form_schema:[{key:'application',label:'Ứng dụng',type:'text',required:true,options:[]}]};
beforeEach(()=>{vi.resetAllMocks();apiClient.mockImplementation(async path=>path==='/catalog/options'?{categories:[{id:1,name:'Tài khoản'}],units:[]}:path.startsWith('/catalog?')?{items:[service],total:1}:path==='/auth/csrf'?{csrfToken:'test-csrf'}:{});});
function mount(role,mutate){return render(<MemoryRouter><ToolboxSessionProvider><CatalogPage user={{id:1,role}} mutate={mutate} url={path=>path}/></ToolboxSessionProvider></MemoryRouter>);}
it('END_USER submits only on explicit conditions consent, retains inputs and nonce after failure',async()=>{
 const mutate=vi.fn().mockRejectedValueOnce(new Error('Mất phản hồi')).mockResolvedValue({id:2,ticket_code:'TEST-2',approval_status:'PENDING'});mount('END_USER',mutate);
 fireEvent.click(await screen.findByRole('button',{name:/Cấp quyền ứng dụng/}));expect(screen.queryByRole('button',{name:'Quản lý dịch vụ'})).toBeNull();const send=screen.getByRole('button',{name:'Gửi yêu cầu dịch vụ'});expect(send.disabled).toBe(true);
 fireEvent.change(screen.getByLabelText('Nhu cầu của bạn'),{target:{value:'Cần làm việc trên LMS'}});fireEvent.change(screen.getByLabelText('Ứng dụng *'),{target:{value:'LMS'}});fireEvent.click(screen.getByRole('checkbox'));fireEvent.click(send);await screen.findByRole('alert');expect(screen.getByLabelText('Ứng dụng *').value).toBe('LMS');const first=mutate.mock.calls[0][2];
 fireEvent.click(send);await screen.findByRole('status');expect(mutate.mock.calls[1][2]).toEqual(first);expect(first.conditions_accepted).toBe(true);expect(first.request_id).toMatch(/^[a-f0-9-]{36}$/);expect(screen.getByRole('status').textContent).toContain('chưa xác nhận hoàn thành');
});
it('Admin config uses a bounded real form builder, safe hidden default, and preserves failed edits',async()=>{
 const mutate=vi.fn().mockRejectedValue(new Error('Chưa lưu được'));mount('ADMIN',mutate);fireEvent.click(screen.getByRole('button',{name:'Quản lý dịch vụ'}));await screen.findByRole('button',{name:'Tạo dịch vụ'});fireEvent.click(screen.getByRole('button',{name:'Tạo dịch vụ'}));
 fireEvent.change(screen.getByLabelText('Tên dịch vụ'),{target:{value:'Hỗ trợ VPN'}});fireEvent.change(screen.getByLabelText('Mô tả dịch vụ'),{target:{value:'Đội IT kiểm tra VPN theo quy trình.'}});await waitFor(()=>expect(screen.getByRole('option',{name:'Tài khoản'})).toBeTruthy());fireEvent.change(screen.getByLabelText('Danh mục dịch vụ'),{target:{value:'1'}});fireEvent.click(screen.getByRole('button',{name:'Thêm trường'}));fireEvent.change(screen.getByLabelText('Nhãn trường'),{target:{value:'Ứng dụng cần truy cập'}});
 const visibility=screen.getByRole('checkbox',{name:'Mở nhận yêu cầu dịch vụ'});expect(visibility.checked).toBe(false);fireEvent.click(screen.getByRole('button',{name:'Lưu cấu hình dịch vụ'}));await screen.findByRole('alert');expect(screen.getByLabelText('Tên dịch vụ').value).toBe('Hỗ trợ VPN');expect(mutate.mock.calls[0][2].form_schema[0].label).toBe('Ứng dụng cần truy cập');expect(mutate.mock.calls[0][2].is_active).toBe(false);
});
it('empty catalog has a direct support path and never invents provisioned services',async()=>{
 apiClient.mockResolvedValue({items:[],total:0});mount('END_USER',vi.fn());await screen.findByText(/Chưa có dịch vụ phù hợp đang mở/);expect(screen.getByRole('link',{name:'Gửi yêu cầu hỗ trợ'})).toBeTruthy();expect(screen.queryByRole('button',{name:'Gửi yêu cầu dịch vụ'})).toBeNull();
});
it('approval is explicit, versioned and CSRF-protected; own Admin request has no decision controls',async()=>{
 const onSaved=vi.fn();const ticket={id:8,reporter_id:2,ticket_kind:'SERVICE_REQUEST',version:4,approval_status:'PENDING',service_snapshot:{...service,sla:{response_minutes:30,resolution_minutes:240},sla_starts:'APPROVAL'},service_answers:{application:'LMS'}};
 const view=render(<ServiceTicketPanel ticket={ticket} user={{id:1,role:'ADMIN'}} onSaved={onSaved}/>);const approve=screen.getByRole('button',{name:'Phê duyệt yêu cầu dịch vụ'});expect(approve.disabled).toBe(true);fireEvent.change(screen.getByLabelText('Lý do phê duyệt hoặc từ chối'),{target:{value:'Đã xác minh phạm vi quyền phù hợp.'}});fireEvent.click(screen.getByRole('checkbox'));fireEvent.click(approve);await waitFor(()=>expect(onSaved).toHaveBeenCalled());const options=apiClient.mock.calls.find(([path])=>path==='/service-approvals/8')[1];expect(options.headers['X-CSRF-Token']).toBe('test-csrf');expect(JSON.parse(options.body)).toMatchObject({version:4,decision:'APPROVED',confirmed:true});
 view.rerender(<ServiceTicketPanel ticket={{...ticket,reporter_id:1}} user={{id:1,role:'ADMIN'}}/>);expect(screen.queryByRole('button',{name:'Phê duyệt yêu cầu dịch vụ'})).toBeNull();
});
