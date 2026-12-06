import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter,Route,Routes,Link} from 'react-router-dom';
import {afterEach,expect,it,vi} from 'vitest';
import GuideReader from '../knowledge/GuideReader';
import QuickChecks from './QuickChecks';
import DiagnosticPage from './DiagnosticPage';
import {ToolboxSessionProvider,useToolboxSession} from '../../components/ToolboxSessionProvider';
import {apiClient} from '../../api/client';
vi.mock('../../api/client',()=>({apiClient:vi.fn(async()=>({items:[]}))}));
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
const article={id:71,version:2,title:'Kiểm tra máy in',category_name:'Thiết bị',body:'1. Kiểm tra nguồn.\n2. Kiểm tra hàng đợi.',summary:'Các bước an toàn',feedback:{}};
function Draft(){const{draftReport,draftDiagnosticId}=useToolboxSession();return <><pre>{draftReport}</pre><span>{draftDiagnosticId||'NO_ORIGINAL_SESSION'}</span></>;}
it('guide progress persists through navigation, transfers actual attempted steps and does not auto-confirm resolution',()=>{
 const feedback=vi.fn();render(<MemoryRouter><ToolboxSessionProvider><Routes><Route path="/" element={<><GuideReader article={article} onBack={()=>{}} onFeedback={feedback}/><Link to="/away">Tạm rời</Link></>}/><Route path="/away" element={<Link to="/">Quay lại</Link>}/><Route path="/tickets/new" element={<Draft/>}/></Routes></ToolboxSessionProvider></MemoryRouter>);
 fireEvent.click(screen.getByLabelText('Tôi đã thử bước 1'));expect(feedback).not.toHaveBeenCalled();fireEvent.click(screen.getByText('Tạm rời'));fireEvent.click(screen.getByText('Quay lại'));expect(screen.getByLabelText('Tôi đã thử bước 1').checked).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'Gửi ticket kèm bước đã thử'}));expect(screen.getByText(/Người dùng đã đánh dấu thử 1\/2 bước/)).toBeTruthy();expect(screen.getByText('NO_ORIGINAL_SESSION')).toBeTruthy();expect(feedback).not.toHaveBeenCalled();
});
it('changing from an active diagnosis requires an explicit discard choice',()=>{
 const confirm=vi.spyOn(window,'confirm').mockReturnValue(false);
 function Setup(){const{setDiagnosticDraft}=useToolboxSession();return <button onClick={()=>setDiagnosticDraft(current=>({...current,category:'NETWORK',answers:[{question_id:'scope',choice:'one'}]}))}>Tạo bản nháp đang làm</button>;}
 render(<MemoryRouter><ToolboxSessionProvider><Routes><Route path="/" element={<><Setup/><GuideReader article={article} onBack={()=>{}} onFeedback={()=>{}}/></>}/><Route path="/diagnostics" element={<p>Đã sang chẩn đoán</p>}/></Routes></ToolboxSessionProvider></MemoryRouter>);
 fireEvent.click(screen.getByText('Tạo bản nháp đang làm'));fireEvent.click(screen.getByRole('button',{name:'Tiếp tục chẩn đoán'}));expect(confirm).toHaveBeenCalledTimes(1);expect(screen.queryByText('Đã sang chẩn đoán')).toBeNull();
});
it('quick checks make only two same-origin reads on demand and require a separate report selection',async()=>{
 const fetch=vi.fn().mockResolvedValue({ok:true,status:200,arrayBuffer:async()=>new ArrayBuffer(0)});vi.stubGlobal('fetch',fetch);const onRecord=vi.fn();render(<QuickChecks onRecord={onRecord}/>);expect(fetch).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Kiểm tra kết nối trang hỗ trợ'}));await screen.findByText('Chọn kết quả này cho báo cáo');expect(fetch.mock.calls.map(([url])=>url)).toEqual(['/theme-init.js','/api/v1/health']);expect(fetch.mock.calls.every(([,options])=>options.credentials==='omit')).toBe(true);expect(onRecord).not.toHaveBeenCalled();
 fireEvent.click(screen.getByText('Chọn kết quả này cho báo cáo'));expect(onRecord.mock.calls[0][0].detail).toMatch(/không xác nhận Internet/);expect(screen.getByText('Đã chọn vào bản nháp').disabled).toBe(true);
});
it('manual step results are saved with context while unselected browser evidence stays private',async()=>{
 apiClient.mockResolvedValue({items:[]});const mutate=vi.fn().mockRejectedValue(new Error('Synthetic retry'));
 render(<MemoryRouter><ToolboxSessionProvider><DiagnosticPage user={{id:9,role:'END_USER'}} mutate={mutate} url={path=>path}/></ToolboxSessionProvider></MemoryRouter>);
 fireEvent.change(screen.getByLabelText('Triệu chứng bạn quan sát'),{target:{value:'Wi-Fi máy lab không mở trang'}});fireEvent.click(screen.getByRole('button',{name:'Một thiết bị'}));fireEvent.click(screen.getByRole('button',{name:'Không mở được hoặc báo lỗi kết nối'}));fireEvent.click(screen.getByRole('button',{name:'Đã thử, vẫn lỗi'}));fireEvent.change(screen.getByLabelText('Ghi chú cho bước 1'),{target:{value:'Cáp đã cắm chắc, vẫn lỗi'}});fireEvent.change(screen.getByLabelText('Kết quả sau khi thử giải pháp'),{target:{value:'UNRESOLVED'}});fireEvent.click(screen.getByRole('button',{name:'Lưu kết quả chẩn đoán'}));
 await waitFor(()=>expect(mutate).toHaveBeenCalledTimes(1));const payload=mutate.mock.calls[0][2];expect(payload.action_results[0]).toEqual({key:'link',result:'NO_CHANGE',note:'Cáp đã cắm chắc, vẫn lỗi'});expect(payload.outcome).toBe('UNRESOLVED');expect(payload.evidence).toEqual([]);expect(screen.getByLabelText('Ghi chú cho bước 1').value).toBe('Cáp đã cắm chắc, vẫn lỗi');
});
it('retracting success and revising earlier attempts require fresh final outcome confirmation',()=>{
 apiClient.mockResolvedValue({items:[]});render(<MemoryRouter><ToolboxSessionProvider><DiagnosticPage user={{id:9,role:'END_USER'}} mutate={vi.fn()} url={path=>path}/></ToolboxSessionProvider></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:'Một thiết bị'}));fireEvent.click(screen.getByRole('button',{name:'Chưa kiểm tra được'}));fireEvent.click(screen.getByRole('button',{name:'Đã hết lỗi sau bước này'}));expect(screen.getByLabelText('Kết quả sau khi thử giải pháp').value).toBe('');
 fireEvent.change(screen.getByLabelText('Kết quả sau khi thử giải pháp'),{target:{value:'RESOLVED'}});fireEvent.click(screen.getByRole('button',{name:'Chưa thể thử'}));expect(screen.getByLabelText('Kết quả sau khi thử giải pháp').value).toBe('');
 fireEvent.change(screen.getByLabelText('Kết quả sau khi thử giải pháp'),{target:{value:'RESOLVED'}});fireEvent.click(screen.getByRole('button',{name:'Đã thử, vẫn lỗi'}));expect(screen.getByLabelText('Kết quả sau khi thử giải pháp').value).toBe('');
});
it('notes-only work survives declined reset and viewing historical sessions does not overwrite the draft',async()=>{
 const id='a'.repeat(32);apiClient.mockImplementation(async path=>path==='/diagnostics/sessions'?{items:[{id,category:'NETWORK',outcome:'NOT_TRIED',created_at:'2026-12-03'}]}:path==='/diagnostics/sessions/'+id?{id,category:'SYSTEM',symptoms:'Phiên lịch sử đã lưu',answers:[],outcome:'NOT_TRIED',context:{},action_results:[],report:'Báo cáo lịch sử bất biến',knowledge:[]}:{items:[]});const confirm=vi.spyOn(window,'confirm').mockReturnValue(false);
 render(<MemoryRouter><ToolboxSessionProvider><DiagnosticPage user={{id:9,role:'END_USER'}} mutate={vi.fn()} url={path=>path}/></ToolboxSessionProvider></MemoryRouter>);
 fireEvent.change(screen.getByLabelText('Triệu chứng bạn quan sát'),{target:{value:'Mô tả bản nháp đang làm'}});fireEvent.click(screen.getByRole('button',{name:'Một thiết bị'}));fireEvent.click(screen.getByRole('button',{name:'Chưa kiểm tra được'}));fireEvent.change(screen.getByLabelText('Ghi chú cho bước 1'),{target:{value:'Ghi chú chưa chọn kết quả'}});
 fireEvent.click(screen.getByRole('button',{name:'Điều chỉnh câu trả lời'}));expect(confirm).toHaveBeenCalledTimes(1);expect(screen.getByLabelText('Ghi chú cho bước 1').value).toBe('Ghi chú chưa chọn kết quả');fireEvent.click(screen.getByRole('button',{name:/Máy in không nhận lệnh Kiểm tra/}));expect(confirm).toHaveBeenCalledTimes(2);
 fireEvent.click(await screen.findByRole('button',{name:/Mạng và kết nối Chưa thử giải pháp/}));await screen.findByText('Báo cáo giữ nguyên dữ liệu và hướng dẫn ở thời điểm lưu. Chưa phải kết luận nguyên nhân đã được IT xác minh.');expect(screen.getByLabelText('Triệu chứng bạn quan sát').value).toBe('Phiên lịch sử đã lưu');fireEvent.click(screen.getByRole('button',{name:'Trở lại bản nháp đang làm'}));expect(screen.getByLabelText('Triệu chứng bạn quan sát').value).toBe('Mô tả bản nháp đang làm');expect(screen.getByLabelText('Ghi chú cho bước 1').value).toBe('Ghi chú chưa chọn kết quả');
});
