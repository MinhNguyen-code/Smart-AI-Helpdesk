import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Plus, MessageSquare, RefreshCw } from 'lucide-react';
import { apiClient } from '../../api/client';
import { displayName } from '../../utils/privacy';
import { sampleTickets } from '../previewData';
import { workflowStatus } from '../tickets/ticketWorkflow';
import './portal.css';
const statusNames={OPEN:'Chờ tiếp nhận',IN_PROGRESS:'Đang xử lý',PENDING_USER:'Chờ bạn phản hồi',RESOLVED:'Đã giải quyết',CLOSED:'Đã đóng'};
export default function SupportPortal({user,preview,url,onOpenTicket,mutate,refreshKey=0}){
  const navigate=useNavigate();
  const [data,setData]=useState(preview?{counts:{},recent:sampleTickets.slice(0,3),updates:[],unread:0}:null);
  const [error,setError]=useState('');const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    if(preview)return;
    let stopped=false,timer;const controller=new AbortController();
    async function refresh(){
      if(document.visibilityState==='hidden'){timer=setTimeout(refresh,30000);return;}
      try{const result=await apiClient('/portal',{signal:controller.signal});if(!result?.counts||!Array.isArray(result.recent)||!Array.isArray(result.updates))throw new Error('Chưa tải được dữ liệu yêu cầu cá nhân.');if(!stopped){setData(result);setError('');}}
      catch(failure){if(!stopped)setError(failure.message);}
      finally{if(!stopped)timer=setTimeout(refresh,30000);}
    }
    refresh();return()=>{stopped=true;controller.abort();clearTimeout(timer);};
  },[preview,user.id,attempt,refreshKey]);
  async function openUpdate(item){
    try{
      if(!preview&&!item.is_read)await mutate(`/notifications/${item.id}/read`,'PATCH',{});
      setData(current=>({...current,updates:current.updates.map(value=>value.id===item.id?{...value,is_read:true}:value),unread:Math.max(0,current.unread-(item.is_read?0:1))}));
      window.dispatchEvent(new Event('sihdesk:notifications-changed'));
      if(item.conversation_id)navigate(url('/chat')+`${preview?'&':'?'}conversation=${item.conversation_id}`);else onOpenTicket({id:item.ticket_id});
    }catch(failure){setError(failure.message);}
  }
  return <div className="support-portal"><header className="page-header"><div><h1>Hỗ trợ sự cố IT</h1><p>Xin chào, {displayName(user.full_name)}. Báo sự cố để nhận hướng dẫn hoặc theo dõi yêu cầu đã gửi.</p></div><Link className="button primary" to={url('/tickets/new')}><Plus size={18}/>Gửi yêu cầu hỗ trợ</Link></header>
    {error&&<p className="alert" role="alert">{error}<button onClick={()=>setAttempt(n=>n+1)}>Thử lại</button></p>}
    {!data&&!error&&<p role="status">Đang tải yêu cầu cá nhân…</p>}
    <section className="portal-counts" aria-label="Trạng thái yêu cầu cá nhân">{['OPEN','IN_PROGRESS','RESOLVED'].map(status=><Link key={status} to={url('/tickets')} state={status==='RESOLVED'?{completed:true}:status==='OPEN'?{status}:undefined}><span>{({OPEN:'Mới',IN_PROGRESS:'Đang xử lý',RESOLVED:'Đã xong'})[status]}</span><strong>{data?Number(data.counts[status]||0)+(status==='RESOLVED'?Number(data.counts.CLOSED||0):status==='IN_PROGRESS'?Number(data.counts.PENDING_USER||0):0):'—'}</strong><small>Yêu cầu của bạn</small></Link>)}</section>
    <div className="portal-columns"><section className="panel portal-recent"><header><div><small>THEO DÕI TIẾN ĐỘ</small><h2>Yêu cầu gần đây</h2></div><Link to={url('/tickets')}>Xem tất cả <ArrowRight size={15}/></Link></header>
      {data?.recent.length?data.recent.map(ticket=><button className="portal-ticket" key={ticket.id} onClick={()=>onOpenTicket(ticket)}><span className="portal-ticket-icon"><MessageSquare size={18}/></span><span><small>#{ticket.ticket_code}</small><strong>{ticket.title}</strong><span>{ticket.assignee_name?`Kỹ thuật viên: ${displayName(ticket.assignee_name)}`:'Đang chờ kỹ thuật viên tiếp nhận'}{ticket.updated_at?` · ${new Date(ticket.updated_at).toLocaleDateString('vi-VN')}`:''}</span></span><span className={`portal-status status-${ticket.status}`}>{statusNames[ticket.status]||workflowStatus[ticket.status]}</span><ArrowRight size={16}/></button>):data&&<div className="portal-empty"><MessageSquare size={30}/><h3>Bạn chưa có yêu cầu hỗ trợ</h3><p>Gặp lỗi máy tính, Wi-Fi hay tài khoản? Gửi yêu cầu để bộ phận IT hỗ trợ.</p><Link className="button secondary" to={url('/tickets/new')}>Gửi yêu cầu đầu tiên</Link></div>}
    </section><section className="panel portal-updates"><header><h2>Phản hồi từ bộ phận IT</h2>{data?.unread>0&&<span className="badge">{data.unread} chưa đọc</span>}</header>
      {data?.updates.length?data.updates.map(item=><button className={`portal-update ${!item.is_read?'unread':''}`} key={item.id} onClick={()=>openUpdate(item)}><strong>{item.title}</strong><p>{item.message}</p><small>{new Date(item.created_at).toLocaleString('vi-VN')}</small></button>):<div className="portal-empty"><RefreshCw size={24}/><h3>Chưa có phản hồi mới</h3><p>Khi IT cập nhật yêu cầu, bạn sẽ thấy thông báo tại đây.</p></div>}
    </section></div>
  </div>;
}

