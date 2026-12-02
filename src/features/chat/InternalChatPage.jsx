import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, Shield, Users } from 'lucide-react';
import { apiClient } from '../../api/client';

const SAMPLE_CHAT_MESSAGES = {
  SUPPORT: [
    {
      id: 1,
      channel: 'SUPPORT',
      sender_id: 3,
      sender_name: 'Sinh viên / Cán bộ',
      sender_role: 'END_USER',
      recipient_name: 'Kỹ thuật viên IT',
      message: 'Chào team IT, phòng lab B302 hiện đang mất Wi-Fi ạ.',
      created_at: new Date(Date.now() - 8 * 60000).toISOString(),
    },
    {
      id: 2,
      channel: 'SUPPORT',
      sender_id: 2,
      sender_name: 'Kỹ thuật viên IT',
      sender_role: 'IT_AGENT',
      recipient_name: 'Sinh viên / Cán bộ',
      message: 'Mình đã tiếp nhận thông tin và đang kiểm tra switch tầng 3 rồi nhé.',
      created_at: new Date(Date.now() - 5 * 60000).toISOString(),
    },
  ],
  IT_INTERNAL: [
    {
      id: 101,
      channel: 'IT_INTERNAL',
      sender_id: 2,
      sender_name: 'Kỹ thuật viên Mạng',
      sender_role: 'IT_AGENT',
      recipient_name: null,
      message: 'Switch B302 bị treo cổng uplink, mình đang reset cấu hình.',
      created_at: new Date(Date.now() - 4 * 60000).toISOString(),
    },
  ],
};

function formatTime(value) {
  if (!value) return '';
  try {
    return new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function InternalChatPage({ user, preview, mutate }) {
  const isStaff = ['IT_AGENT', 'ADMIN'].includes(user?.role) || preview;
  const [channel, setChannel] = useState('SUPPORT');
  const [messages, setMessages] = useState(() => (preview ? SAMPLE_CHAT_MESSAGES.SUPPORT : []));
  const [participants, setParticipants] = useState([]);
  const [recipientId, setRecipientId] = useState('');
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(!preview);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const threadEndRef = useRef(null);

  const loadMessages = useCallback(async activeChannel => {
    if (preview) {
      setMessages(SAMPLE_CHAT_MESSAGES[activeChannel] || []);
      return;
    }
    try {
      const data = await apiClient(`/chat/messages?channel=${encodeURIComponent(activeChannel)}`);
      setMessages(Array.isArray(data) ? data : []);
      setError('');
    } catch (failure) {
      setError(failure.message || 'Không thể tải tin nhắn.');
    } finally {
      setLoading(false);
    }
  }, [preview]);

  useEffect(() => {
    if (preview) return;
    apiClient('/chat/participants')
      .then(list => setParticipants(Array.isArray(list) ? list : []))
      .catch(() => {});
  }, [preview]);

  useEffect(() => {
    setLoading(!preview);
    loadMessages(channel);
    if (preview) return undefined;
    const timer = setInterval(() => {
      loadMessages(channel);
    }, 4000);
    return () => clearInterval(timer);
  }, [channel, loadMessages, preview]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  async function handleSend(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setError('');
    try {
      if (preview) {
        const selectedTarget = participants.find(p => String(p.id) === String(recipientId));
        setMessages(current => [
          ...current,
          {
            id: Date.now(),
            channel,
            sender_id: user?.id || 1,
            sender_name: user?.full_name || 'Bạn (Xem mẫu)',
            sender_role: user?.role || 'ADMIN',
            recipient_name: selectedTarget?.full_name || null,
            message: text,
            created_at: new Date().toISOString(),
          },
        ]);
        setDraft('');
        return;
      }
      const created = await mutate('/chat/messages', 'POST', {
        channel,
        message: text,
        ...(recipientId ? { recipient_id: Number(recipientId) } : {}),
      });
      setMessages(current => [...current, created]);
      setDraft('');
    } catch (failure) {
      setError(failure.message || 'Không thể gửi tin nhắn.');
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="chat-page" aria-label="Trao đổi nội bộ">
      <header className="page-header">
        <div>
          <small>KẾT NỐI TRỰC TUYẾN</small>
          <h1>Trao đổi nội bộ</h1>
          <p>Nhắn tin trực tiếp giữa người dùng với IT Agent và kênh phối hợp nội bộ đội IT.</p>
        </div>
        <div className="chat-tabs" role="tablist" aria-label="Chọn kênh trò chuyện">
          <button
            type="button"
            role="tab"
            aria-selected={channel === 'SUPPORT'}
            className={`button ${channel === 'SUPPORT' ? 'primary' : 'secondary'}`}
            onClick={() => { setChannel('SUPPORT'); setRecipientId(''); }}
          >
            <Users size={15} aria-hidden="true" />
            <span>Hỗ trợ (User ↔ IT Agent)</span>
          </button>
          {isStaff && (
            <button
              type="button"
              role="tab"
              aria-selected={channel === 'IT_INTERNAL'}
              className={`button ${channel === 'IT_INTERNAL' ? 'primary' : 'secondary'}`}
              onClick={() => { setChannel('IT_INTERNAL'); setRecipientId(''); }}
            >
              <Shield size={15} aria-hidden="true" />
              <span>Nội bộ đội IT</span>
            </button>
          )}
        </div>
      </header>

      {error && <p className="alert" role="alert">{error}</p>}

      <div className="panel chat-shell">
        <div className="chat-thread" role="log" aria-live="polite" aria-label="Lịch sử tin nhắn">
          {loading && <div className="loading">Đang tải hội thoại…</div>}
          {!loading && messages.length === 0 && (
            <div className="empty">
              <MessageSquare size={22} aria-hidden="true" />
              <p>Chưa có tin nhắn nào trong kênh này. Hãy bắt đầu cuộc trò chuyện!</p>
            </div>
          )}
          {messages.map(item => {
            const mine = user?.id ? item.sender_id === user.id : false;
            return (
              <article key={item.id} className={`chat-bubble ${mine ? 'is-mine' : ''}`}>
                <header className="chat-bubble-head">
                  <strong>{item.sender_name}</strong>
                  <span className="badge">{item.sender_role}</span>
                  {item.recipient_name && <small>→ {item.recipient_name}</small>}
                  <time>{formatTime(item.created_at)}</time>
                </header>
                <p>{item.message}</p>
              </article>
            );
          })}
          <div ref={threadEndRef} />
        </div>

        <form className="chat-composer" onSubmit={handleSend}>
          {!preview && participants.length > 0 && (
            <select
              aria-label="Chọn người nhận (tùy chọn)"
              value={recipientId}
              onChange={event => setRecipientId(event.target.value)}
            >
              <option value="">Gửi chung cả kênh</option>
              {participants
                .filter(p => channel === 'SUPPORT' || ['IT_AGENT', 'ADMIN'].includes(p.role))
                .map(person => (
                  <option key={person.id} value={person.id}>
                    {person.full_name} ({person.role})
                  </option>
                ))}
            </select>
          )}
          <input
            type="text"
            aria-label="Nhập nội dung tin nhắn"
            placeholder={channel === 'IT_INTERNAL' ? 'Trao đổi nội bộ giữa IT Agent / Admin…' : 'Nhắn tin cho IT Agent / hỗ trợ…'}
            maxLength={2000}
            value={draft}
            onChange={event => setDraft(event.target.value)}
          />
          <button type="submit" className="button primary" disabled={sending || !draft.trim()}>
            <Send size={15} aria-hidden="true" />
            <span>{sending ? 'Đang gửi…' : 'Gửi'}</span>
          </button>
        </form>
      </div>
    </section>
  );
}
