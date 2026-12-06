import {useEffect,useState} from 'react';
import {apiClient} from '../../api/client';
export default function TeamChannelAdmin({mutate,preview}){
 const [channels,setChannels]=useState([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function refresh(){if(!preview)setChannels(await apiClient('/chat/management/channels'));}
 useEffect(()=>{refresh().catch(failure=>setError(failure.message));},[preview]);
 async function change(row){setBusy(true);setError('');try{if(!row.id)await mutate('/chat/management/channels','POST',{unit_id:row.unit_id});else await mutate(`/chat/management/channels/${row.id}`,'PATCH',{is_archived:!row.is_archived});await refresh();}catch(failure){setError(failure.message);}finally{setBusy(false);}}
 return <section className="panel channel-management"><header><h2>Kênh phối hợp của đội hỗ trợ</h2><p>Thành viên lấy trực tiếp từ đội phía trên. Quyền quản lý cấu hình không tự cấp quyền đọc tin nhắn.</p></header>{error&&<p className="alert" role="alert">{error}</p>}{channels.map(row=><div className="access-request-row" key={row.unit_id}><div><strong>{row.name}</strong><p>{row.is_archived?'Đã lưu trữ · thành viên chỉ đọc lịch sử':row.id?'Kênh đang hoạt động':'Chưa mở kênh'}</p></div><button className="button secondary" disabled={busy} onClick={()=>change(row)}>{!row.id?'Tạo kênh đội':row.is_archived?'Mở lại kênh':'Lưu trữ kênh'}</button></div>)}{!channels.length&&<p className="muted">Kênh sẽ gắn với đội hỗ trợ thực tế khi đội được cấu hình.</p>}</section>;
}
