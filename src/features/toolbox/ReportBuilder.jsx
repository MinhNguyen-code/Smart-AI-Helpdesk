import {useEffect,useMemo,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {apiClient} from '../../api/client';
import {supportReport} from './toolboxLogic';

function download(content,type,name) {
  const link=document.createElement('a');const url=URL.createObjectURL(new Blob([content],{type}));
  link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function ReportBuilder({rows,setRows,notes,setNotes,setDraftReport,getReportAttemptId,url,user,preview,expanded=false}) {
  const [target,setTarget]=useState(''),[ticket,setTicket]=useState(null),[work,setWork]=useState(null),[consent,setConsent]=useState(false),[reason,setReason]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const navigate=useNavigate();
  const report=useMemo(()=>supportReport(rows,notes),[rows,notes]);
  useEffect(()=>setConsent(false),[report]);
  const count=rows.filter(row=>row.selected).length,hasContent=count>0||Boolean(notes.trim());
  const staff=['ADMIN','IT_AGENT'].includes(user?.role);
  async function load(){
    setBusy(true);setError('');setTicket(null);setConsent(false);setNotice('');
    try{
      if(!/^[1-9]\d{0,9}$/.test(target))throw new Error('Nhập ID ticket là số nguyên dương.');
      const data=await apiClient(`/tickets/${target}`),record=await apiClient(`/tickets/${target}/work`);
      if(!record.can_edit)throw new Error('Bạn chưa có quyền ghi hồ sơ này hoặc ticket không ở trạng thái cho phép.');
      setTicket(data);setWork(record);
    }catch(failure){setError(failure.message);}finally{setBusy(false);}
  }
  async function attach(){
    setBusy(true);setError('');setNotice('');
    try{
      if(!consent||!hasContent||!ticket||report.length>4000)throw new Error('Kiểm tra lựa chọn/nội dung và xác nhận lưu trước khi gửi (tối đa 4000 ký tự).');
      const key=JSON.stringify([ticket.id,report,reason]);
      const clientMessageId=getReportAttemptId(key);
      const {csrfToken}=await apiClient('/auth/csrf');
      await apiClient(`/tickets/${ticket.id}/work/entries`,{method:'POST',headers:{'X-CSRF-Token':csrfToken},body:JSON.stringify({ticket_version:ticket.version,entry_type:'DIAGNOSIS',body:report,client_message_id:clientMessageId,override_reason:reason})});
      setNotice('Đã lưu báo cáo vào nhật ký kỹ thuật nội bộ. Không gửi thành phản hồi công khai.');setConsent(false);setTicket(null);
    }catch(failure){setError(failure.message);}finally{setBusy(false);}
  }
  return <section className={`tool-report ${expanded?'expanded':''}`} aria-label="Báo cáo hỗ trợ"><header><small>BÁO CÁO CỦA BẠN</small><h2>Chọn kết quả để chia sẻ</h2><p>Kết quả giữ trong bộ nhớ phiên này khi chuyển trang, mất khi tải lại/đăng xuất. Chưa gửi lên server.</p></header>
    {!rows.length?<div className="tool-empty">Chưa có kết quả. Chạy một công cụ để bắt đầu.</div>:<><p>{count}/{rows.length} kết quả được chọn</p><ul className="report-selection">{rows.map(row=><li key={row.id}><label><input type="checkbox" checked={row.selected} onChange={e=>{setConsent(false);setRows(current=>current.map(item=>item.id===row.id?{...item,selected:e.target.checked}:item));}}/><span><strong>{row.title}</strong><small>{row.source} · {new Date(row.at).toLocaleTimeString('vi-VN')}</small></span></label><button className="icon-button" aria-label={`Xóa kết quả ${row.title}`} onClick={()=>{setRows(current=>current.filter(item=>item.id!==row.id));setConsent(false);}}>×</button></li>)}</ul></>}
    <label>Ghi chú do bạn cung cấp<textarea rows={3} maxLength={2000} value={notes} onChange={e=>{setNotes(e.target.value);setConsent(false);}} placeholder="Thời điểm, triệu chứng, điều chưa xác minh…"/></label>
    <details open={expanded} className="report-preview"><summary>Xem trước báo cáo · {report.length} ký tự</summary><pre>{report}</pre></details>
    <div className="tool-actions"><button className="button secondary" disabled={!hasContent} onClick={()=>download(report,'text/plain;charset=utf-8','helpdesk-report.txt')}>Tải TXT</button><button className="button secondary" disabled={!hasContent} onClick={()=>download(JSON.stringify({schema:'sihdesk.toolbox.v1',results:rows.filter(row=>row.selected).map(({selected,...rest})=>rest),userNotes:notes},null,2),'application/json','helpdesk-report.json')}>Tải JSON</button></div>
    <button className="button primary" disabled={!hasContent||report.length>9500} onClick={()=>{setDraftReport(report);navigate(url('/tickets/new'),{state:{toolboxReportDraft:true}});}}>Đưa vào bản nháp yêu cầu hỗ trợ</button><small>Bạn kiểm tra và bấm gửi tại biểu mẫu ticket. Không tự tạo yêu cầu.</small>
    {staff&&expanded&&<details><summary>Lưu vào hồ sơ IT hiện có</summary>{preview?<p>Chế độ xem mẫu không ghi hồ sơ. Đăng nhập local để đính kèm vào ticket được phép xử lý.</p>:<><label>ID ticket<input inputMode="numeric" maxLength={10} value={target} onChange={e=>{setTarget(e.target.value);setTicket(null);setConsent(false);}} placeholder="ID số, xem trong hồ sơ ticket"/></label><button className="button secondary" disabled={busy||!target} onClick={load}>Kiểm tra quyền hồ sơ</button>{ticket&&<><p>#{ticket.ticket_code} · {ticket.title}</p>{work?.admin_override&&<label>Lý do Admin ghi thay kỹ thuật viên<input maxLength={1000} value={reason} onChange={e=>{setReason(e.target.value);setConsent(false);}}/></label>}<label className="report-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>Tôi đã xem trước và đồng ý lưu các kết quả đã chọn vào nhật ký nội bộ ticket này.</label><button className="button primary" disabled={busy||!consent||!hasContent||report.length>4000||(work?.admin_override&&reason.trim().length<5)} onClick={attach}>Lưu báo cáo nội bộ</button></>}{report.length>4000&&<p>Chọn ít kết quả hơn để ghi hồ sơ (tối đa 4000 ký tự).</p>}</>}</details>}
    {error&&<p className="alert" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}
    {!!rows.length&&<button className="text-button" onClick={()=>{setRows([]);setNotes('');setConsent(false);setTicket(null);setNotice('Đã xóa báo cáo khỏi bộ nhớ trang.');}}>Xóa toàn bộ kết quả & ghi chú</button>}
  </section>;
}
