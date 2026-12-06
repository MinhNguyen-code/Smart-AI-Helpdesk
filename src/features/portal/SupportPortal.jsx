import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Plus, MessageSquare, Bot, BookOpen, RefreshCw, Wrench, ClipboardList } from 'lucide-react';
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
  return <div className="support-portal"><header className="portal-welcome"><div><small>CỔNG HỖ TRỢ IT · BTEC FPT</small><p>Xin chào, {displayName(user.full_name)}.</p><h1>Bộ phận IT có thể giúp gì<br/>cho bạn hôm nay?</h1><p>Tự kiểm tra theo từng bước, tìm hướng dẫn phù hợp hoặc gửi yêu cầu kèm những điều đã thử.</p><div className="portal-value-actions"><Link className="button primary" to={url('/diagnostics')}><Wrench size={18}/>Tự kiểm tra sự cố</Link><Link className="button secondary" to={url('/tickets/new')}><Plus size={18}/>Gửi yêu cầu hỗ trợ</Link></div></div><aside><span className="portal-support-mark"><MessageSquare size={36}/></span><strong>Từ triệu chứng đến bước xử lý cụ thể</strong><p>Thông tin của bạn chỉ được chia sẻ trong phạm vi hỗ trợ được cấp quyền.</p><Link to={url('/guides')}>Thử hướng dẫn tự xử lý <ArrowRight size={15}/></Link></aside></header>
    {error&&<p className="alert" role="alert">{error}<button onClick={()=>setAttempt(n=>n+1)}>Thử lại</button></p>}
    {!data&&!error&&<p role="status">Đang tải yêu cầu cá nhân…</p>}
    <section className="portal-counts" aria-label="Trạng thái yêu cầu cá nhân">{['OPEN','IN_PROGRESS','PENDING_USER','RESOLVED'].map(status=><Link key={status} to={url(`/tickets`)} state={status==='RESOLVED'?{completed:true}:{status}}><span>{statusNames[status]}</span><strong>{data?Number(data.counts[status]||0)+(status==='RESOLVED'?Number(data.counts.CLOSED||0):0):'—'}</strong><small>Yêu cầu của bạn</small></Link>)}</section>
    <div className="portal-columns"><section className="panel portal-recent"><header><div><small>THEO DÕI TIẾN ĐỘ</small><h2>Yêu cầu gần đây</h2></div><Link to={url('/tickets')}>Xem tất cả <ArrowRight size={15}/></Link></header>
      {data?.recent.length?data.recent.map(ticket=><button className="portal-ticket" key={ticket.id} onClick={()=>onOpenTicket(ticket)}><span className="portal-ticket-icon"><MessageSquare size={18}/></span><span><small>#{ticket.ticket_code}</small><strong>{ticket.title}</strong><span>{ticket.assignee_name?`Kỹ thuật viên: ${displayName(ticket.assignee_name)}`:'Đang chờ kỹ thuật viên tiếp nhận'}{ticket.updated_at?` · ${new Date(ticket.updated_at).toLocaleDateString('vi-VN')}`:''}</span></span><span className={`portal-status status-${ticket.status}`}>{statusNames[ticket.status]||workflowStatus[ticket.status]}</span><ArrowRight size={16}/></button>):data&&<div className="portal-empty"><MessageSquare size={30}/><h3>Bạn chưa có yêu cầu hỗ trợ</h3><p>Gặp lỗi máy tính, Wi-Fi hay tài khoản? Gửi yêu cầu để bộ phận IT hỗ trợ.</p><Link className="button secondary" to={url('/tickets/new')}>Gửi yêu cầu đầu tiên</Link></div>}
    </section><section className="panel portal-updates"><header><h2>Phản hồi từ bộ phận IT</h2>{data?.unread>0&&<span className="badge">{data.unread} chưa đọc</span>}</header>
      {data?.updates.length?data.updates.map(item=><button className={`portal-update ${!item.is_read?'unread':''}`} key={item.id} onClick={()=>openUpdate(item)}><strong>{item.title}</strong><p>{item.message}</p><small>{new Date(item.created_at).toLocaleString('vi-VN')}</small></button>):<div className="portal-empty"><RefreshCw size={24}/><h3>Chưa có phản hồi mới</h3><p>Khi IT cập nhật yêu cầu, bạn sẽ thấy thông báo tại đây.</p></div>}
    </section></div>
    <section className="portal-shortcuts" aria-label="Hỗ trợ nhanh">{[['/diagnostics',Wrench,'Chẩn đoán sự cố','Thử giải pháp và ghi kết quả từng bước'],['/guides',BookOpen,'Hướng dẫn hỗ trợ','Đánh dấu bước đã thử và chuyển tiếp cho IT'],['/tickets',ClipboardList,'Theo dõi yêu cầu','Tiến độ, phản hồi và người phụ trách'],['/chat',MessageSquare,'Trao đổi với IT','Nhắn với kỹ thuật viên của ticket']].map(([path,Icon,title,description])=><Link to={url(path)} key={path}><Icon size={22}/><span><strong>{title}</strong><small>{description}</small></span><ArrowRight size={16}/></Link>)}</section>
  </div>;
}

