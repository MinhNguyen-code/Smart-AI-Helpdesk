import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {apiClient} from '../../api/client';
import {kinds,states} from './incidentModel';
export default function TicketIncidentsPanel({ticket,user,preview,onNavigate}) {
  const [data,setData]=useState(null),[error,setError]=useState('');
  useEffect(()=>{if(preview||!['ADMIN','IT_AGENT'].includes(user?.role))return;let active=true;apiClient('/tickets/'+ticket.id+'/incidents').then(value=>{if(active){if(!Array.isArray(value.items))throw new Error('Chưa đọc được liên kết điều tra.');setData(value);}}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[ticket.id,ticket.version,user?.id,preview]);
  if(preview||!['ADMIN','IT_AGENT'].includes(user?.role))return null;
  return <section aria-label="Điều tra liên quan"><h3>Sự cố diện rộng và Problem liên quan</h3>{error?<p role="alert">{error}</p>:!data?<p role="status">Đang đọc liên kết điều tra…</p>:data.items.length?data.items.map(row=><p key={row.id}><Link onClick={onNavigate} to={'/incidents?record='+row.id}>{row.title}</Link> · {kinds[row.kind]} · {states[row.status]}</p>):<p>Chưa có liên kết điều tra được phép xem. <Link onClick={onNavigate} to="/incidents">Mở không gian điều tra</Link></p>}</section>;
}
