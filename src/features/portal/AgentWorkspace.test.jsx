import {it,expect,vi} from 'vitest';
import {render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import AgentWorkspace from './AgentWorkspace';
import {apiClient} from '../../api/client';
vi.mock('../../api/client',()=>({apiClient:vi.fn()}));
it('refreshes ticket counts and cards after a successful lifecycle change',async()=>{
 const ticket={id:8,ticket_code:'INC-8',title:'Mất Wi-Fi phòng học',status:'IN_PROGRESS',priority:'P3'};
 apiClient.mockResolvedValue({counts:{IN_PROGRESS:1,PENDING_USER:0},recent:[ticket],teams:[]});
 const props={user:{id:2,full_name:'Kỹ thuật viên Lan'},url:path=>path};
 const view=render(<MemoryRouter><AgentWorkspace {...props} refreshKey={0}/></MemoryRouter>);
 await screen.findByRole('button',{name:/Mất Wi-Fi phòng học Đang xử lý/});
 apiClient.mockResolvedValue({counts:{IN_PROGRESS:0,PENDING_USER:1},recent:[{...ticket,status:'PENDING_USER'}],teams:[]});
 view.rerender(<MemoryRouter><AgentWorkspace {...props} refreshKey={1}/></MemoryRouter>);
 await screen.findByRole('button',{name:/Mất Wi-Fi phòng học Chờ người dùng/});
 await waitFor(()=>expect(screen.getByRole('link',{name:/Chờ người dùng 1/})).toBeTruthy());
 expect(screen.getByRole('link',{name:/Đang xử lý 0/})).toBeTruthy();
});
