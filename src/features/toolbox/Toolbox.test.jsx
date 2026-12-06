import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter,useLocation} from 'react-router-dom';
import {afterEach,expect,it,vi} from 'vitest';
import ToolboxPage from './ToolboxPage';
import {MediaTool,PasswordTool} from './SmartTools';
import {useToolWorker} from './useToolWorker';
import {ToolboxSessionProvider,useToolboxSession} from '../../components/ToolboxSessionProvider';
const user={id:2,role:'IT_AGENT'},url=value=>value;
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.restoreAllMocks();});

it('starts with no selected result and preserves user notes when opening report builder',async()=>{
 render(<MemoryRouter><ToolboxPage technical {...{user,url}}/></MemoryRouter>);
 fireEvent.change(screen.getByLabelText('Ghi chú do bạn cung cấp'),{target:{value:'Cần IT xác minh'}});
 fireEvent.click(screen.getByRole('button',{name:/IPv4 Subnet Calculator/}));
 fireEvent.click(screen.getByRole('button',{name:'Tính subnet'}));
 expect(screen.getByText('192.168.1.0/24')).toBeTruthy();
 const checkbox=screen.getByRole('checkbox');expect(checkbox.checked).toBe(false);
 fireEvent.click(checkbox);
 fireEvent.click(screen.getByRole('button',{name:/Mở trình tạo báo cáo đầy đủ/}));
 expect(screen.getByLabelText('Ghi chú do bạn cung cấp').value).toBe('Cần IT xác minh');
 expect(screen.getByText(/Network|network/)).toBeTruthy();
});
it('password reports exclude the entered secret and raw password is only local state',()=>{
 const record=vi.fn();render(<PasswordTool record={record}/>);
 fireEvent.change(screen.getByLabelText('Chuỗi cần đánh giá'),{target:{value:'PrivatePassword#789012'}});
 fireEvent.click(screen.getByRole('button',{name:'Chỉ ghi nhận đánh giá'}));
 expect(record).toHaveBeenCalled();expect(JSON.stringify(record.mock.calls)).not.toContain('PrivatePassword#789012');
 fireEvent.click(screen.getByRole('button',{name:'Xóa chuỗi'}));expect(screen.getByLabelText('Chuỗi cần đánh giá').value).toBe('');
});
it('stops webcam tracks when leaving and also closes a permission grant that arrives late',async()=>{
 const stop=vi.fn(),play=vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue();
 const stream={getTracks:()=>[{stop,getSettings:()=>({width:640,height:480})}]};
 const getUserMedia=vi.fn().mockResolvedValue(stream);
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia}});
 const {unmount}=render(<MediaTool kind="camera" record={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'Bật Webcam'}));
 await waitFor(()=>expect(play).toHaveBeenCalled());unmount();expect(stop).toHaveBeenCalledTimes(1);
 let grant;getUserMedia.mockReturnValueOnce(new Promise(resolve=>{grant=resolve;}));
 const late=render(<MediaTool kind="camera" record={vi.fn()}/>);fireEvent.click(screen.getByRole('button',{name:'Bật Webcam'}));late.unmount();
 await act(async()=>grant(stream));expect(stop).toHaveBeenCalledTimes(2);
});
it('reports permission errors without claiming a successful device check',async()=>{
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:vi.fn().mockRejectedValue(new DOMException('denied','NotAllowedError'))}});
 const record=vi.fn();render(<MediaTool kind="microphone" record={record}/>);fireEvent.click(screen.getByRole('button',{name:'Bật Microphone'}));
 expect(await screen.findByRole('alert')).toBeTruthy();expect(record).not.toHaveBeenCalled();
});
it('terminates a hung worker on timeout and on unmount',async()=>{
 vi.useFakeTimers();const terminate=vi.fn();
 vi.stubGlobal('Worker',class{terminate=terminate;postMessage=vi.fn();});
 function Harness(){const {run,busy,error}=useToolWorker();return <><button onClick={()=>run('regex',{pattern:'(a+)+$',text:'a'.repeat(100)+'!'} )}>run</button><span>{busy?'busy':'idle'}</span>{error&&<p role="alert">{error}</p>}</>;}
 const mounted=render(<Harness/>);fireEvent.click(screen.getByRole('button',{name:'run'}));expect(screen.getByText('busy')).toBeTruthy();
 await act(async()=>vi.advanceTimersByTimeAsync(1501));expect(screen.getByRole('alert').textContent).toMatch(/vượt thời gian/);expect(terminate).toHaveBeenCalledTimes(1);
 fireEvent.click(screen.getByRole('button',{name:'run'}));mounted.unmount();expect(terminate).toHaveBeenCalledTimes(2);
});
it('passes a selected report to a ticket draft without issuing a write',async()=>{
 function Location(){const location=useLocation();const {draftReport}=useToolboxSession();return <><output data-testid="draft">{location.state?.toolboxReportDraft?draftReport:''}</output><output data-testid="history-state">{JSON.stringify(location.state)}</output></>;}
 render(<MemoryRouter><ToolboxSessionProvider><ToolboxPage {...{user,url}}/><Location/></ToolboxSessionProvider></MemoryRouter>);
 fireEvent.change(screen.getByLabelText('Ghi chú do bạn cung cấp'),{target:{value:'Máy in cần kiểm tra'}});
 fireEvent.click(screen.getByRole('button',{name:'Đưa vào bản nháp yêu cầu hỗ trợ'}));
 expect(screen.getByTestId('draft').textContent).toContain('Máy in cần kiểm tra');
 expect(screen.getByTestId('history-state').textContent).not.toContain('Máy in cần kiểm tra');
});
