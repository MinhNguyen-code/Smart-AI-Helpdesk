import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach,expect,it,vi} from 'vitest';
import KnowledgePage from './KnowledgePage';
import {apiClient} from '../../api/client';
vi.mock('../../api/client',()=>({apiClient:vi.fn()}));
const category={id:1,name:'Mạng',is_active:1,version:1},row={id:7,title:'Hướng dẫn Wi-Fi',summary:'Kết nối an toàn',body:'Kiểm tra trạng thái và mã lỗi trước khi báo IT.',category_id:1,category_name:'Mạng',audience:'ALL',status:'DRAFT',version:1,current_revision:1,published_revision:null};
beforeEach(()=>{vi.resetAllMocks();apiClient.mockImplementation(async path=>{
 if(path==='/knowledge/categories')return{items:[category]};if(path.startsWith('/knowledge/manage?'))return{items:[row],total:1};if(path.startsWith('/knowledge?'))return{items:[{...row,version:3}],total:1};
 if(path==='/knowledge/7/edit')return row;if(path==='/knowledge/7')return{...row,version:3,my_feedback:{helpful:null,resolved:null},feedback:{helpful_yes:0,helpful_no:0,resolved_yes:0}};
 throw new Error('Unexpected '+path);
});});
function mount(role='END_USER',mutate=vi.fn()){return render(<MemoryRouter><KnowledgePage user={{id:1,role}} mutate={mutate}/></MemoryRouter>);}
it('END_USER sees published reader controls and explicit versioned feedback only',async()=>{
 const mutate=vi.fn().mockResolvedValue({saved:true});mount('END_USER',mutate);
 await screen.findByRole('button',{name:/Hướng dẫn Wi-Fi/});expect(screen.queryByRole('button',{name:'Quản lý bài viết'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:/Hướng dẫn Wi-Fi/}));await screen.findByRole('heading',{name:'Hướng dẫn Wi-Fi'});
 expect(mutate).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'Đã giải quyết sự cố'}));await waitFor(()=>expect(mutate).toHaveBeenCalledWith('/knowledge/7/feedback','POST',{revision:3,resolved:true}));
});
it('failed saves retain draft and retry request identity; success enables review submission',async()=>{
 const mutate=vi.fn().mockRejectedValueOnce(new Error('API tạm thời không khả dụng')).mockResolvedValue({id:7,version:1,current_revision:1});mount('IT_AGENT',mutate);
 await screen.findByRole('button',{name:/Hướng dẫn Wi-Fi/});fireEvent.click(screen.getByRole('button',{name:'Quản lý bài viết'}));await screen.findByRole('button',{name:'Soạn bài mới'});fireEvent.click(screen.getByRole('button',{name:'Soạn bài mới'}));
 fireEvent.change(screen.getByLabelText('Tiêu đề bài viết'),{target:{value:'Bản nháp cần kiểm tra'}});fireEvent.change(screen.getByLabelText(/Nội dung hướng dẫn/),{target:{value:'Các bước hướng dẫn tổng hợp đã được kiểm tra.'}});
 fireEvent.click(screen.getByRole('button',{name:'Lưu bản nháp'}));await screen.findByRole('alert');expect(screen.getByLabelText('Tiêu đề bài viết').value).toBe('Bản nháp cần kiểm tra');
 const requestId=mutate.mock.calls[0][2].request_id;expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
 fireEvent.click(screen.getByRole('button',{name:'Lưu bản nháp'}));await screen.findByRole('button',{name:'Gửi kiểm duyệt'});expect(mutate.mock.calls[1][2].request_id).toBe(requestId);
});
it('ADMIN publication needs a deliberate review confirmation',async()=>{
 apiClient.mockImplementation(async path=>path==='/knowledge/categories'?{items:[category]}:path==='/knowledge/7/edit'?{...row,status:'IN_REVIEW'}:{items:[{...row,status:'IN_REVIEW'}],total:1});
 mount('ADMIN');await screen.findByRole('button',{name:'Quản lý bài viết'});fireEvent.click(screen.getByRole('button',{name:'Quản lý bài viết'}));await screen.findByRole('button',{name:/Hướng dẫn Wi-Fi/});fireEvent.click(screen.getByRole('button',{name:/Hướng dẫn Wi-Fi/}));
 const publish=await screen.findByRole('button',{name:'Xuất bản phiên bản này'});expect(publish.disabled).toBe(true);fireEvent.click(screen.getByRole('checkbox'));expect(publish.disabled).toBe(false);
});
