import { useEffect, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { apiClient } from '../../api/client';

export default function NotificationMenu({ mutate, onTicket, onConversation, onService, onAppointment }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ items: [], unreadCount: 0 });
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true, timer, loading = false, backoff = 30000;
    const refresh = async () => {
      clearTimeout(timer);
      if(!active || document.visibilityState==='hidden' || loading) return;
      loading=true;let delay=30000;
      try { const result=await apiClient('/notifications'); if(active){setData(result);setError('');}backoff=30000; }
      catch(failure) { if(active)setError(failure.message);backoff=Math.min(backoff*2,120000);delay=Math.max(backoff,failure.retryAfterMs||0); }
      finally { loading=false;if(active)timer=setTimeout(refresh,delay); }
    };
    refresh();
    window.addEventListener('sihdesk:notifications-changed',refresh);
    document.addEventListener('visibilitychange',refresh);
    return () => { active = false; clearTimeout(timer); window.removeEventListener('sihdesk:notifications-changed',refresh);document.removeEventListener('visibilitychange',refresh); };
  }, []);
  async function mark(item) {
    try {
      if (!item.is_read) await mutate(`/notifications/${item.id}/read`, 'PATCH', {});
      setData(current => ({ items: current.items.map(value => value.id === item.id ? { ...value, is_read: true } : value),
        unreadCount: Math.max(0, current.unreadCount - (item.is_read ? 0 : 1)) }));
      setOpen(false);
      if (item.conversation_id) onConversation?.(item.conversation_id);
      else if (item.ticket_id) onTicket(item.ticket_id);
      else if(item.it_service_id)onService?.(item.it_service_id);
      else if(item.appointment_id)onAppointment?.(item.appointment_id);
    } catch (failure) { setError(failure.message); }
  }
  async function markAll() {
    try {
      await mutate('/notifications/read-all', 'POST', {});
      setData(current => ({ items: current.items.map(item => ({ ...item, is_read: true })), unreadCount: 0 }));
    } catch (failure) { setError(failure.message); }
  }
  return <div className="notification-menu"><button className="icon-button notification-bell" aria-label={`Thông báo (${data.unreadCount} chưa đọc)`} aria-expanded={open} onClick={() => setOpen(!open)}><Bell size={20}/>{data.unreadCount > 0 && <span className="notification-count">{data.unreadCount}</span>}</button>{open && <div className="notification-panel panel"><header><strong>Thông báo</strong><button className="icon-button" aria-label="Đóng thông báo" onClick={() => setOpen(false)}><X size={16}/></button></header>{error && <p className="alert" role="alert">{error}</p>}{data.items.length ? <><button className="text-button" onClick={markAll}>Đánh dấu tất cả đã đọc</button><div className="notification-list">{data.items.map(item => <button key={item.id} className={`notification-item ${item.is_read ? '' : 'unread'}`} onClick={() => mark(item)}><strong>{item.title}</strong><span>{item.message}</span><small>{new Date(item.created_at).toLocaleString('vi-VN')}</small></button>)}</div></> : <p>Chưa có thông báo.</p>}</div>}</div>;
}
