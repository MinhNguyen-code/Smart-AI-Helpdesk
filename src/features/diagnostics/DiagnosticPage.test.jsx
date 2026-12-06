import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {Link,MemoryRouter,Route,Routes} from 'react-router-dom';
import {beforeEach,expect,it,vi} from 'vitest';
import DiagnosticPage from './DiagnosticPage';
import CreateTicket from '../tickets/CreateTicket';
import {ToolboxSessionProvider,useToolboxSession} from '../../components/ToolboxSessionProvider';
import {apiClient} from '../../api/client';
vi.mock('../../api/client',()=>({apiClient:vi.fn()}));
beforeEach(()=>{vi.resetAllMocks();apiClient.mockImplementation(async path=>{
 if(path==='/diagnostics/sessions')return{items:[]};
 if(path.startsWith('/diagnostics/suggestions?'))return{items:[{id:7,version:2,title:'Wi-Fi đã xuất bản',body:'Kiểm tra kết nối an toàn trước khi ghi nhận kết quả.'}]};
 if(path.startsWith('/diagnostics/sessions/'))return{id:'a'.repeat(32),category:'NETWORK',answers:[],symptoms:'Triệu chứng riêng',outcome:'UNRESOLVED',report:'Nguyên nhân chưa xác minh',knowledge:[]};
 return{};
 });});
function mount(mutate){return render(<MemoryRouter initialEntries={['/diagnostics']}><ToolboxSessionProvider><Routes><Route path="/diagnostics" element={<DiagnosticPage user={{id:1,role:'END_USER'}} mutate={mutate} url={path=>path}/>}/><Route path="/tools" element={<Link to="/diagnostics">Trở lại chẩn đoán</Link>}/></Routes></ToolboxSessionProvider></MemoryRouter>);}
function complete(){fireEvent.change(screen.getByLabelText('Triệu chứng bạn quan sát'),{target:{value:'Triệu chứng riêng'}});fireEvent.click(screen.getByRole('button',{name:'Một thiết bị'}));fireEvent.click(screen.getByRole('button',{name:'Không mở được hoặc báo lỗi kết nối'}));}
it('offers bounded published knowledge before outcome; only the category is requested',async()=>{
 const mutate=vi.fn();mount(mutate);complete();await screen.findByText('Wi-Fi đã xuất bản');
 expect(screen.getByLabelText('Kết quả sau khi thử giải pháp').value).toBe('NOT_TRIED');expect(mutate).not.toHaveBeenCalled();
 const paths=apiClient.mock.calls.map(([path])=>path);expect(paths).toContain('/diagnostics/suggestions?category=NETWORK');expect(paths.join()).not.toContain('Triệu');
});
it('keeps unsaved answers and retry identity through Toolbox navigation, clears them on reload',async()=>{
 const mutate=vi.fn().mockRejectedValueOnce(new Error('Mất phản hồi')).mockResolvedValue({id:'a'.repeat(32)});const view=mount(mutate);complete();
 fireEvent.change(screen.getByLabelText('Kết quả sau khi thử giải pháp'),{target:{value:'UNRESOLVED'}});fireEvent.click(screen.getByRole('button',{name:'Lưu kết quả chẩn đoán'}));await screen.findByRole('alert');
 const first=mutate.mock.calls[0][2];expect(first.request_id).toMatch(/^[a-f0-9-]{36}$/);
 fireEvent.click(screen.getByRole('link',{name:'Mở công cụ kiểm tra phù hợp'}));fireEvent.click(screen.getByRole('link',{name:'Trở lại chẩn đoán'}));
 expect(screen.getByLabelText('Triệu chứng bạn quan sát').value).toBe('Triệu chứng riêng');expect(screen.getByLabelText('Kết quả sau khi thử giải pháp').value).toBe('UNRESOLVED');
 fireEvent.click(screen.getByRole('button',{name:'Lưu kết quả chẩn đoán'}));await waitFor(()=>expect(mutate).toHaveBeenCalledTimes(2));expect(mutate.mock.calls[1][2]).toEqual(first);await screen.findByText(/Đã lưu kết quả do bạn cung cấp/);
 view.unmount();mount(vi.fn());expect(screen.getByLabelText('Triệu chứng bạn quan sát').value).toBe('');expect(screen.queryByLabelText('Kết quả sau khi thử giải pháp')).toBeNull();
});
function DraftFixture({onSubmit}){const{setDraftReport}=useToolboxSession();return<><button onClick={()=>setDraftReport('Chi tiết riêng cần kiểm tra trước khi chia sẻ','b'.repeat(32))}>Nạp bản nháp</button><CreateTicket key="draft" categories={[{id:1,name:'IT'}]} onSubmit={onSubmit} useToolboxDraft/></>;}
it('shares the original diagnostic only with an explicit default-off attachment selection',async()=>{
 const onSubmit=vi.fn();render(<ToolboxSessionProvider><DraftFixture onSubmit={onSubmit}/></ToolboxSessionProvider>);fireEvent.click(screen.getByRole('button',{name:'Nạp bản nháp'}));
 const consent=screen.getByRole('checkbox');expect(consent.checked).toBe(false);expect(screen.getByText(/kể cả phần bạn xóa khỏi mô tả/)).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Tiêu đề sự cố *'),{target:{value:'Yêu cầu đã kiểm tra'}});fireEvent.change(screen.getByLabelText(/Mô tả chi tiết/),{target:{value:'Chỉ chia sẻ mô tả này'}});fireEvent.change(screen.getByLabelText('Danh mục *'),{target:{value:'1'}});
 fireEvent.click(screen.getByRole('button',{name:'Gửi yêu cầu'}));expect(onSubmit.mock.calls[0][0].diagnostic_session_id).toBeUndefined();expect(onSubmit.mock.calls[0][0].description).toBe('Chỉ chia sẻ mô tả này');
 fireEvent.click(consent);fireEvent.click(screen.getByRole('button',{name:'Gửi yêu cầu'}));expect(onSubmit.mock.calls[1][0].diagnostic_session_id).toBe('b'.repeat(32));expect(onSubmit.mock.calls[1][0].description).toBe('Chỉ chia sẻ mô tả này');
});
