import { useCallback,useEffect,useLayoutEffect,useRef,useState } from 'react';
import { ArrowLeft,ArrowDown,Hash,LockKeyhole,MessageCircle,Search,Send,Check,CheckCheck,Users,RefreshCw,Shield,ExternalLink } from 'lucide-react';
import { apiClient } from '../../api/client';
import { displayName } from '../../utils/privacy';
import './chat.css';
import {useTheme} from '../../components/ThemeProvider';
const roles={ADMIN:'Quản trị viên',IT_AGENT:'Kỹ thuật viên',END_USER:'Người dùng',CHANNEL:'Kênh đội hỗ trợ'};
const kinds={TEAM_CHANNEL:'Kênh đội hỗ trợ',DIRECT_MESSAGE:'Tin nhắn trực tiếp',TICKET_SUPPORT:'Hỗ trợ theo ticket'};
const statusNames={OPEN:'Chờ tiếp nhận',IN_PROGRESS:'Đang xử lý',PENDING_USER:'Chờ phản hồi',RESOLVED:'Đã giải quyết',CLOSED:'Đã đóng'};
const roomLabel=room=>room.kind==='TICKET_SUPPORT'&&room.ticket_code?.length>16?displayName(room.name).replace(room.ticket_code,room.ticket_code.slice(0,8)+'…'):displayName(room.name);
const previewRooms=[
 {id:1,key:'conversation:1',kind:'TEAM_CHANNEL',unit_id:1,name:'IT Mạng',role:'CHANNEL',can_send:true,unread:0},
 {id:2,key:'conversation:2',kind:'DIRECT_MESSAGE',name:'Kỹ thuật viên Lan',role:'IT_AGENT',can_send:true,unread:0},
 {id:3,key:'conversation:3',kind:'TICKET_SUPPORT',name:'INC-1024 · Kỹ thuật viên Lan',role:'IT_AGENT',ticket_id:1024,ticket_code:'INC-1024',ticket_title:'Máy tính không kết nối Wi-Fi',ticket_status:'IN_PROGRESS',assignee_name:'Kỹ thuật viên Lan',can_send:true,unread:0},
];
const previewMessages={1:[{id:11,sender_id:2,sender_name:'Kỹ thuật viên Lan',sender_role:'IT_AGENT',message:'Mình đang kiểm tra kết nối mạng tại phòng máy. Nhờ đội cập nhật nếu có thêm sự cố.',created_at:new Date(Date.now()-300000).toISOString()}],
 3:[{id:31,sender_id:2,sender_name:'Kỹ thuật viên Lan',sender_role:'IT_AGENT',message:'Chào bạn, lỗi này xuất hiện trên một thiết bị hay nhiều thiết bị? Bạn giúp mình ghi lại mã lỗi nhé.',created_at:new Date(Date.now()-180000).toISOString()}]};
const time=value=>new Date(value).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'});
const day=value=>new Date(value).toLocaleDateString('vi-VN');
function Avatar({name,channel}){return <span className={`messenger-avatar ${channel?'is-channel':''}`} aria-hidden="true">{channel?<Hash size={18}/>:displayName(name).split(/\s+/).slice(-2).map(part=>part[0]).join('').toUpperCase()}</span>;}
export default function InternalChatPage({user:suppliedUser,preview=false,query='',mutate,onOpenTicket}){
 const user=suppliedUser||(preview?{id:1,role:'ADMIN',full_name:'Quản trị viên mẫu'}:null);
 const staff=['ADMIN','IT_AGENT'].includes(user?.role);
 const [rooms,setRooms]=useState(()=>preview?previewRooms.filter(room=>staff||room.kind==='TICKET_SUPPORT'):[]);
 const [colleagues,setColleagues]=useState([]);const [active,setActive]=useState(null);const [messages,setMessages]=useState([]);
 const [drafts,setDrafts]=useState({});const [search,setSearch]=useState('');const [error,setError]=useState('');const [sendError,setSendError]=useState('');
 const [openError,setOpenError]=useState(''),[openAttempt,setOpenAttempt]=useState(0),[opening,setOpening]=useState(false);
 const [loading,setLoading]=useState(!preview);const [loadingMessages,setLoadingMessages]=useState(false);const [sending,setSending]=useState(false);
 const [mobileThread,setMobileThread]=useState(false);const [older,setOlder]=useState(false);const [loadingOlder,setLoadingOlder]=useState(false);
 const [newMessages,setNewMessages]=useState(false);const [showMembers,setShowMembers]=useState(false);
 const {theme}=useTheme();
 const thread=useRef(null),nearBottom=useRef(true),composing=useRef(false),activeId=useRef(null),messageRef=useRef([]),retryKeys=useRef({}),readCursors=useRef({}),prependHeight=useRef(null),previewStore=useRef({...previewMessages}),refreshSidebar=useRef(()=>{}),refreshThread=useRef(()=>{}),selection=useRef(0);
 activeId.current=active?.id;messageRef.current=messages;
 const selectRoom=useCallback(async room=>{
   const attempt=++selection.current;
   setOpenError('');setSendError('');setShowMembers(false);setOpening(true);
   try{
    const selected=room.open?(preview?{...room,id:Date.now(),key:`conversation:${Date.now()}`,can_send:true}:await mutate('/chat/conversations','POST',room.open)):room;
    if(attempt!==selection.current)return;
    setActive(selected);activeId.current=selected.id;setMessages(preview?previewStore.current[selected.id]||[]:[]);messageRef.current=[];
    setMobileThread(true);setOlder(false);nearBottom.current=true;setNewMessages(false);setLoadingMessages(!preview);
    setRooms(list=>list.some(item=>item.id===selected.id)?list:[selected,...list.filter(item=>item.key!==room.key)]);
   }catch(failure){if(attempt===selection.current)setOpenError(failure.message);}
   finally{if(attempt===selection.current)setOpening(false);}
 },[mutate,preview]);
 useEffect(()=>{
   const params=new URLSearchParams(query),ticket=params.get('ticket'),target=params.get('conversation');
   if(!/^\d+$/.test(ticket||'')&&!/^\d+$/.test(target||''))return;
   const attempt=++selection.current;
   // Wait until effect replay has settled before writing a ticket conversation.
   queueMicrotask(async()=>{
    if(attempt!==selection.current)return;
    if(preview){const sample=previewRooms.find(room=>ticket?room.ticket_id===Number(ticket):room.id===Number(target));if(sample)selectRoom(sample);return;}
    if(/^\d+$/.test(ticket||'')){
      selectRoom({key:`ticket:${ticket}`,open:{kind:'TICKET_SUPPORT',ticket_id:Number(ticket)}});
      return;
    }
    setOpenError('');setOpening(true);
    try{
      const room=await apiClient(`/chat/conversations/${target}`);
      if(attempt===selection.current)selectRoom(room);
    }catch(failure){if(attempt===selection.current){setOpenError(failure.message);setOpening(false);}}
   });
   return()=>{++selection.current;};
 },[query,preview,selectRoom,openAttempt]);
 useEffect(()=>{
   if(preview){setRooms(previewRooms.filter(room=>staff||room.kind==='TICKET_SUPPORT'));setLoading(false);return;}
   let stopped=false,timer,controller;let failures=0;
   async function refresh(){
    if(stopped)return;clearTimeout(timer);timer=undefined;
    if(document.visibilityState==='hidden'){timer=setTimeout(refresh,15000);return;}
    controller?.abort();controller=new AbortController();
    try{
     const [data,people]=await Promise.all([apiClient('/chat/conversations',{signal:controller.signal}),staff?apiClient('/chat/colleagues',{signal:controller.signal}).catch(()=>[]):[]]);
     if(stopped)return;const list=[...data.items,...data.suggested];setRooms(list);setColleagues(people);setError('');failures=0;
    }catch(failure){if(!stopped&&failure.name!=='AbortError'){setError(failure.message);failures++;if([401,403,404].includes(failure.status)){setMessages([]);setActive(previous=>previous?{...previous,can_send:false}:previous);}}}
    finally{if(!stopped){setLoading(false);timer=setTimeout(refresh,Math.min(60000,15000*2**failures));}}
   }
   refreshSidebar.current=refresh;refresh();
   const visibility=()=>{if(document.visibilityState==='hidden'){controller?.abort();clearTimeout(timer);}else refresh();};
   document.addEventListener('visibilitychange',visibility);
   return()=>{stopped=true;clearTimeout(timer);controller?.abort();document.removeEventListener('visibilitychange',visibility);};
 },[preview,user?.id,staff]);
 useEffect(()=>{
   if(!active?.id||preview)return;
   let stopped=false,timer,controller;let failures=0;const id=active.id;
   async function refresh(){
    if(stopped)return;clearTimeout(timer);timer=undefined;
    if(document.visibilityState==='hidden'){timer=setTimeout(refresh,15000);return;}
    controller?.abort();controller=new AbortController();
    try{
     const last=messageRef.current.at(-1)?.id;const after=last?`?after_id=${last}`:'';
     const [data,detail]=await Promise.all([apiClient(`/chat/conversations/${id}/messages${after}`,{signal:controller.signal}),apiClient(`/chat/conversations/${id}`,{signal:controller.signal})]);
     if(stopped||activeId.current!==id)return;
     setActive(detail);setMessages(previous=>{const ids=new Set(previous.map(item=>item.id));return[...previous,...data.items.filter(item=>!ids.has(item.id))].map(item=>item.sender_id===user.id&&detail.peer_read_id?{...item,read:detail.peer_read_id>=item.id}:item);});
     if(!last)setOlder(data.has_more);setError('');failures=0;
     const currentLast=data.items.at(-1)?.id||last;
     if(currentLast&&readCursors.current[id]!==currentLast&&nearBottom.current&&thread.current?.getClientRects().length){
       try{await mutate(`/chat/conversations/${id}/read`,'POST',{last_message_id:currentLast});readCursors.current[id]=currentLast;setRooms(list=>list.map(item=>item.id===id?{...item,unread:0}:item));window.dispatchEvent(new Event('sihdesk:notifications-changed'));}catch{}
     }
     if(data.has_more&&last){timer=setTimeout(refresh,500);return;}
    }catch(failure){if(!stopped&&failure.name!=='AbortError'){setError(failure.message);failures++;if([401,403,404].includes(failure.status)){setMessages([]);setActive(previous=>previous?{...previous,can_send:false}:previous);}}}
    finally{if(!stopped){setLoadingMessages(false);if(!timer)timer=setTimeout(refresh,Math.min(60000,15000*2**failures));}}
   }
   refreshThread.current=refresh;refresh();
   const visibility=()=>{if(document.visibilityState==='hidden'){controller?.abort();clearTimeout(timer);}else refresh();};document.addEventListener('visibilitychange',visibility);
   return()=>{stopped=true;clearTimeout(timer);controller?.abort();document.removeEventListener('visibilitychange',visibility);};
 },[active?.id,preview,user?.id,mutate]);
 useEffect(()=>{if(nearBottom.current)thread.current?.scrollTo?.({top:thread.current.scrollHeight,behavior:'auto'});else if(messages.length)setNewMessages(true);},[messages.at(-1)?.id,active?.id]);
 useLayoutEffect(()=>{if(prependHeight.current!==null&&thread.current){thread.current.scrollTop+=thread.current.scrollHeight-prependHeight.current;prependHeight.current=null;}},[messages[0]?.id]);
 async function loadOlder(){if(!active||loadingOlder||!messages.length)return;const id=active.id;setLoadingOlder(true);
   try{const data=await apiClient(`/chat/conversations/${id}/messages?before_id=${messages[0].id}`);if(activeId.current!==id)return;prependHeight.current=thread.current?.scrollHeight??null;setMessages(previous=>[...data.items,...previous]);setOlder(data.has_more);}catch(failure){setError(failure.message);}finally{setLoadingOlder(false);}}
 const key=active?.key||'',draft=drafts[key]||'';
 function setDraft(value){setDrafts(previous=>({...previous,[key]:value}));if(retryKeys.current[key]?.text!==value.trim())delete retryKeys.current[key];}
 async function send(event){event?.preventDefault();const text=draft.trim();if(!text||!active?.can_send||sending)return;const room=active;
   const clientId=retryKeys.current[key]?.id||crypto.randomUUID();retryKeys.current[key]={id:clientId,text};setSending(true);setSendError('');
   try{const created=preview?{id:Date.now(),sender_id:user.id,sender_name:user.full_name,sender_role:user.role,message:text,created_at:new Date().toISOString()}:await mutate(`/chat/conversations/${room.id}/messages`,'POST',{message:text,client_message_id:clientId});
    if(preview)previewStore.current[room.id]=[...(previewStore.current[room.id]||[]),created];
    if(activeId.current===room.id){nearBottom.current=true;setMessages(previous=>previous.some(item=>item.id===created.id)?previous:[...previous,created]);}
    setDrafts(previous=>previous[key]?.trim()===text?{...previous,[key]:''}:previous);delete retryKeys.current[key];if(!preview)refreshSidebar.current();
   }catch(failure){if(activeId.current===room.id)setSendError(failure.message);}finally{setSending(false);}}
 function keyDown(event){if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing&&!composing.current){event.preventDefault();send();}}

 function listKeys(event){if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;const list=[...event.currentTarget.querySelectorAll('[role="tab"]')];const index=list.indexOf(document.activeElement);const next=event.key==='Home'?0:event.key==='End'?list.length-1:(index+(event.key==='ArrowDown'?1:-1)+list.length)%list.length;event.preventDefault();list[next]?.focus();}
 const term=search.trim().toLocaleLowerCase('vi');const visible=rooms.filter(room=>`${room.name} ${room.ticket_title||''} ${room.ticket_code||''}`.toLocaleLowerCase('vi').includes(term));
 const matches=staff&&term?colleagues.filter(person=>displayName(person.full_name).toLocaleLowerCase('vi').includes(term)):[];
 return <section className={`messenger-page ${mobileThread?'is-thread-open':''}`} data-chat-theme={theme} aria-label={staff?'Không gian trao đổi':'Trao đổi với IT'}>
  <header className="messenger-page-heading"><div><small>{staff?'KHÔNG GIAN PHỐI HỢP':'CỔNG HỖ TRỢ IT'}</small><h1>{staff?'Trao đổi nội bộ':'Trao đổi với IT'}</h1><p>{staff?'Kênh đội, đồng nghiệp và hỗ trợ theo từng ticket.':'Trao đổi riêng với kỹ thuật viên phụ trách yêu cầu của bạn.'}</p></div></header>
  {opening&&<p role="status">Đang mở hội thoại…</p>}
  {openError&&<div className="messenger-connection" role="alert"><span>Chưa mở được hội thoại. {openError}</span>{query&&<button type="button" onClick={()=>setOpenAttempt(value=>value+1)}>Thử mở lại hội thoại</button>}</div>}
  <div className="messenger-workspace"><aside className="messenger-sidebar" aria-label="Danh sách hội thoại"><div className="messenger-sidebar-heading"><strong>{staff?'Hội thoại':'Yêu cầu hỗ trợ'}</strong><span>{rooms.length}</span></div><label className="messenger-search"><Search size={16}/><input aria-label="Tìm hội thoại hoặc thành viên" placeholder={staff?'Tìm tên, đội hoặc ticket…':'Tìm yêu cầu của bạn…'} value={search} onChange={event=>setSearch(event.target.value)}/></label>
   <div className="messenger-room-list" role="tablist" aria-label="Chọn hội thoại" aria-orientation="vertical" onKeyDown={listKeys}>
    {loading&&<p role="status" className="messenger-list-empty">Đang tải hội thoại…</p>}
    {(staff?['TEAM_CHANNEL','DIRECT_MESSAGE','TICKET_SUPPORT']:['TICKET_SUPPORT']).map(kind=><div key={kind}><h2 className="messenger-section-title">{kinds[kind]}</h2>{visible.filter(room=>room.kind===kind).map(room=><button role="tab" aria-selected={active?.id?active.id===room.id:false} aria-controls="chat-thread-panel" id={`room-${room.key}`} className={`messenger-room ${active?.id&&active.id===room.id?'is-selected':''}`} key={room.key} onClick={()=>selectRoom(room)}><Avatar name={room.name} channel={kind==='TEAM_CHANNEL'}/><span className="messenger-room-copy"><strong>{roomLabel(room)}</strong><small>{kind==='TICKET_SUPPORT'?room.ticket_title:kind==='TEAM_CHANNEL'?'Chỉ thành viên đội':roles[room.role]}</small></span>{room.unread>0&&<span className="messenger-unread" aria-label={`${room.unread} tin chưa đọc`}>{room.unread>99?'99+':room.unread}</span>}</button>)}
      {!loading&&!visible.some(room=>room.kind===kind)&&<p className="messenger-list-empty">{kind==='TICKET_SUPPORT'?'Chưa có hội thoại hỗ trợ phù hợp.':kind==='TEAM_CHANNEL'?'Bạn chưa tham gia kênh đội nào.':'Tìm tên đồng nghiệp để bắt đầu.'}</p>}</div>)}
    {matches.length>0&&<div><h2 className="messenger-section-title">Đồng nghiệp được phép liên hệ</h2>{matches.map(person=><button role="tab" aria-selected="false" className="messenger-room" key={person.id} onClick={()=>selectRoom({open:{kind:'DIRECT_MESSAGE',peer_id:person.id}})}><Avatar name={person.full_name}/><span className="messenger-room-copy"><strong>{displayName(person.full_name)}</strong><small>{roles[person.role]}</small></span></button>)}</div>}
   </div><div className="messenger-sidebar-note"><Shield size={15}/><span>{staff?'Tin nhắn riêng chỉ dành cho hai người tham gia. Quyền kênh đội theo thành viên hiện tại.':'Chỉ bạn và kỹ thuật viên đang phụ trách được xem hội thoại ticket.'}</span></div></aside>
   <section className="messenger-conversation" id="chat-thread-panel" role="tabpanel" aria-label={active?.name||'Nội dung hội thoại'}>
    {active?<><header className="messenger-thread-heading"><button className="icon-button messenger-back" aria-label="Trở lại danh sách hội thoại" onClick={()=>{setMobileThread(false);document.getElementById(`room-${active.key}`)?.focus();}}><ArrowLeft size={19}/></button><Avatar name={active.name} channel={active.kind==='TEAM_CHANNEL'}/><div className="messenger-thread-title"><h2>{displayName(active.name)}</h2><p><LockKeyhole size={12}/>{kinds[active.kind]}{active.is_archived?' · Đã lưu trữ':''}</p></div><button className="icon-button" aria-label="Xem thành viên hội thoại" onClick={()=>setShowMembers(value=>!value)}><Users size={17}/></button></header>
     {active.ticket_id&&<div className="messenger-ticket-context"><div><strong>#{active.ticket_code} · {active.ticket_title}</strong><small>{statusNames[active.ticket_status]} · {active.assignee_name||'Đang chờ kỹ thuật viên'}</small></div><button onClick={()=>onOpenTicket?.({id:active.ticket_id})}>Mở hồ sơ<ExternalLink size={13}/></button></div>}
     {showMembers&&<div className="messenger-member-panel">{active.members?.length?active.members.map(person=><span key={person.id}>{displayName(person.full_name)} · {roles[person.role]}</span>):<p>Phạm vi: {kinds[active.kind]}. Danh sách thành viên được tải từ quyền hiện tại.</p>}</div>}
     {error&&<div className="messenger-connection" role="alert"><span>Chưa thể đồng bộ. {error}</span><button onClick={()=>refreshThread.current()}>Thử lại</button></div>}
     <div className="messenger-thread" role="log" aria-label="Lịch sử tin nhắn" aria-live="polite" aria-relevant="additions" ref={thread} onScroll={()=>{const el=thread.current;if(el){nearBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<70;if(nearBottom.current)setNewMessages(false);}}}>
      {older&&<button className="messenger-load-older" disabled={loadingOlder} onClick={loadOlder}>{loadingOlder?'Đang tải…':'Xem tin nhắn cũ hơn'}</button>}
      {loadingMessages?<div className="messenger-empty" role="status">Đang tải tin nhắn…</div>:!messages.length?<div className="messenger-empty"><MessageCircle size={30}/><h3>Bắt đầu trao đổi tại đây</h3><p>{active.kind==='TICKET_SUPPORT'?'Chat là trao đổi nhanh; phản hồi chính thức và tệp đính kèm nằm trong hồ sơ ticket.':'Gửi cập nhật liên quan đến công việc IT trong phạm vi hội thoại này.'}</p></div>:messages.map((item,index)=>{const previous=messages[index-1],mine=item.sender_id===user?.id,newDay=!previous||day(previous.created_at)!==day(item.created_at),grouped=!newDay&&previous.sender_id===item.sender_id&&Date.parse(item.created_at)-Date.parse(previous.created_at)<300000;
       return <div key={item.id} className="messenger-entry">{newDay&&<div className="messenger-date"><span>{day(item.created_at)}</span></div>}<article className={`messenger-message ${mine?'is-mine':''} ${grouped?'is-grouped':''}`}>{!mine&&!grouped&&<Avatar name={item.sender_name}/>}<div className="messenger-message-content">{!grouped&&<header><strong>{mine?'Bạn':displayName(item.sender_name)}</strong><span>{roles[item.sender_role]}</span></header>}<p>{item.message}</p><footer><time dateTime={item.created_at}>{time(item.created_at)}</time>{mine&&<span>{item.read?<CheckCheck size={13}/>:<Check size={13}/>}<span>{item.read?'Đã đọc':'Đã gửi'}</span></span>}</footer></div></article></div>;})}
     </div>
     {newMessages&&<button className="messenger-new" onClick={()=>{thread.current?.scrollTo?.({top:thread.current.scrollHeight,behavior:'smooth'});nearBottom.current=true;setNewMessages(false);}}><ArrowDown size={14}/>Tin nhắn mới</button>}
     <form className="messenger-composer" onSubmit={send}>{!active.can_send&&<p role="status">{active.ticket_id&&!['RESOLVED','CLOSED'].includes(active.ticket_status)?'Đang chờ kỹ thuật viên tiếp nhận. Bạn có thể bổ sung thông tin bằng phản hồi trong hồ sơ ticket.':'Hội thoại đang chỉ đọc. Lịch sử được giữ nguyên. Kiểm tra hồ sơ để xem các thao tác được phép.'}</p>}{sendError&&<p role="alert">{sendError} Nội dung vẫn được giữ; bạn có thể thử lại.</p>}<div className="messenger-compose-field"><textarea aria-label="Nhập nội dung tin nhắn" placeholder="Viết tin nhắn hỗ trợ IT…" rows={2} maxLength={2000} value={draft} disabled={!active.can_send} onChange={event=>setDraft(event.target.value)} onKeyDown={keyDown} onCompositionStart={()=>{composing.current=true;}} onCompositionEnd={()=>{composing.current=false;}}/><button type="submit" className="messenger-send" disabled={sending||!draft.trim()||!active.can_send} aria-label={sendError?'Thử gửi lại tin nhắn':'Gửi tin nhắn'}><Send size={18}/><span>{sending?'Đang gửi…':sendError?'Thử lại':'Gửi'}</span></button></div><footer><span>Enter để gửi · Shift + Enter xuống dòng</span><span>{draft.length}/2000</span></footer></form>
    </>:<><div className="messenger-empty"><MessageCircle size={34}/><h3>{staff?'Chọn một hội thoại':'Trao đổi với kỹ thuật viên của bạn'}</h3><p>{staff?'Chọn kênh đội, đồng nghiệp hoặc ticket để tiếp tục công việc.':'Chọn một yêu cầu bên trái để nhắn tin với kỹ thuật viên đang phụ trách. Nếu chưa có ticket, hãy gửi yêu cầu hỗ trợ trước.'}</p></div>{error&&<div className="messenger-connection" role="alert">{error}<button onClick={()=>refreshSidebar.current()}>Thử lại</button></div>}</>}
   </section>
  </div>
 </section>;
}
