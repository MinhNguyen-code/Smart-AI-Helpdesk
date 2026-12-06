import {useEffect,useId,useRef,useState} from 'react';
import {apiClient} from '../../api/client';
import './ticket-work.css';
const stages=[['diagnosis','1. Chẩn đoán'],['action','2. Khắc phục'],['verification','3. Kiểm chứng']];
const fieldLabels={location:'Vị trí / phòng',asset_label:'Thiết bị / mã tài sản',diagnosis:'Kết quả kiểm tra ban đầu',root_cause:'Nguyên nhân hoặc điều chưa xác định',actions_taken:'Các bước khắc phục đã thực hiện',verification:'Kết quả kiểm chứng sau xử lý',public_summary:'Nội dung bàn giao cho người dùng',follow_up:'Việc cần theo dõi / phối hợp'};
const stageFields={diagnosis:['location','asset_label','diagnosis','root_cause'],action:['actions_taken','follow_up'],verification:['verification','public_summary']};
const entryLabels={DIAGNOSIS:'Chẩn đoán',ACTION:'Thao tác xử lý',VERIFICATION:'Kiểm chứng',COORDINATION:'Phối hợp',RECORD_UPDATED:'Cập nhật hồ sơ'};
function draftFrom(data){const record=data.record||{};return{...Object.fromEntries(Object.keys(fieldLabels).map(key=>[key,record[key]||''])),template_key:data.template_key,version:record.version||0,checks:record.checks||data.templates?.[data.template_key]?.checks.map(row=>({key:row.key,result:'TODO',note:''}))||[],override_reason:''};}
export default function TicketWorkPanel({ticket,user,preview,onSaved,onState}){
 const [data,setData]=useState(null),[draft,setDraft]=useState(null),[dirty,setDirty]=useState(false),[stage,setStage]=useState('diagnosis');
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[attempt,setAttempt]=useState(0);
 const [entries,setEntries]=useState([]),[more,setMore]=useState(false),[entry,setEntry]=useState({body:'',entry_type:'DIAGNOSIS',id:crypto.randomUUID()});
 const id=useId();const endpoint=`/tickets/${ticket.id}/work`;
 const dirtyRef=useRef(dirty),loadedTicket=useRef(ticket.id);dirtyRef.current=dirty;
 async function mutate(url,method,body){const {csrfToken}=await apiClient('/auth/csrf');return apiClient(url,{method,headers:{'X-CSRF-Token':csrfToken},body:JSON.stringify(body)});}
 async function load(reset=true){const result=await apiClient(endpoint);setData(result);setEntries(result.entries||[]);setMore(Boolean(result.has_more));if(reset&&result.templates){setDraft(draftFrom(result));setDirty(false);}return result;}
 useEffect(()=>{if(preview)return;let active=true;const changedTicket=loadedTicket.current!==ticket.id;loadedTicket.current=ticket.id;apiClient(endpoint).then(result=>{if(!active)return;setData(result);setEntries(result.entries||[]);setMore(Boolean(result.has_more));if(changedTicket||!dirtyRef.current){setDraft(result.templates?draftFrom(result):null);setDirty(false);}setError('');}).catch(failure=>{if(active)setError(failure.message);});return()=>{active=false;};},[ticket.id,ticket.version,preview,attempt]);
 useEffect(()=>{if(data?.templates)onState?.({required:data.required||Boolean(data.record),ready:Boolean(data.readiness?.ready)&&!dirty,summary:data.record?.public_summary||''});},[data,dirty,onState]);
 const change=(key,value)=>{setDraft(current=>({...current,[key]:value}));setDirty(true);setNotice('');};
 async function save(event){event.preventDefault();setBusy(true);setError('');try{
  await mutate(endpoint,'PUT',{...draft,ticket_version:ticket.version});setDirty(false);setNotice('Đã lưu hồ sơ xử lý. Nội dung bàn giao chưa được gửi cho người dùng.');
  try{await load();await onSaved?.();}catch{setError('Đã lưu, nhưng chưa tải lại được hồ sơ. Tải lại trước khi thực hiện thao tác tiếp theo.');}
 }catch(failure){setError(failure.message);}finally{setBusy(false);}}
 async function sendEntry(event){event.preventDefault();setBusy(true);setError('');try{
  await mutate(endpoint+'/entries','POST',{ticket_version:ticket.version,entry_type:entry.entry_type,body:entry.body,client_message_id:entry.id,override_reason:draft.override_reason});
  setEntry({...entry,body:'',id:crypto.randomUUID()});setNotice('Đã ghi nhật ký nội bộ. Không gửi thành phản hồi công khai.');
  try{await load(false);await onSaved?.();}catch{setError('Nhật ký đã lưu; chưa tải lại được hồ sơ.');}
 }catch(failure){setError(failure.message);}finally{setBusy(false);}}
 const reload=async()=>{setBusy(true);try{await load(!dirty);await onSaved?.();setError('');if(dirty)setNotice('Đã tải trạng thái mới. Bản nháp đang sửa vẫn được giữ; kiểm tra phiên bản trước khi lưu lại.');}catch(failure){setError(failure.message);}finally{setBusy(false);}};
 if(preview)return <section className="ticket-work"><h3>Hồ sơ xử lý IT</h3><p>Mở ticket thật trong môi trường kiểm thử để ghi chẩn đoán, cách khắc phục và kiểm chứng.</p></section>;
 if(!data)return <section className="ticket-work"><h3>Hồ sơ xử lý IT</h3>{error?<><p role="alert">{error}</p><button className="button secondary" onClick={()=>setAttempt(n=>n+1)}>Thử tải hồ sơ</button></>:<p role="status">Đang tải hồ sơ xử lý…</p>}</section>;
 if(!data.templates)return <section className="ticket-work work-public"><h3>Tiến độ xử lý của IT</h3><p>{data.progress?.total?`Đã ghi nhận ${data.progress.completed}/${data.progress.total} bước kiểm tra.`:'Kỹ thuật viên sẽ cập nhật quá trình kiểm tra tại đây.'}</p>{data.published_summary&&<><h4>Kết quả bàn giao gần nhất</h4><p className="work-preserve">{data.published_summary}</p></>}<small>Nhật ký kỹ thuật nội bộ được giữ trong phạm vi người xử lý được cấp quyền.</small></section>;
 const template=data.templates[draft.template_key];
 return <section className="ticket-work" aria-label="Hồ sơ xử lý IT">
  <header><div><small>KHÔNG GIAN XỬ LÝ SỰ CỐ</small><h3>Hồ sơ xử lý IT</h3><p>Chẩn đoán → khắc phục → kiểm chứng → bàn giao. Chat dùng để trao đổi, hồ sơ dùng để lưu kết quả công việc.</p></div><button type="button" className="button secondary" onClick={reload} disabled={busy}>Tải lại hồ sơ xử lý</button></header>
  {error&&<p className="work-alert" role="alert">{error} Bản nháp chưa gửi vẫn được giữ.</p>}{notice&&<p className="work-notice" role="status">{notice}</p>}
  {!data.can_edit&&<p className="work-notice">{ticket.status==='OPEN'?'Chọn “Bắt đầu xử lý” sau khi tiếp nhận để cập nhật hồ sơ.':'Hồ sơ đang chỉ đọc. Tiếp tục hoặc mở lại ticket theo các thao tác được phép khi cần xử lý thêm.'}</p>}
  <nav className="work-stages" aria-label="Các phần hồ sơ xử lý">{stages.map(([key,label])=><button type="button" key={key} aria-pressed={stage===key} onClick={()=>setStage(key)}>{label}</button>)}</nav>
  {dirty&&draft.version!==(data.record?.version||0)&&<div className="work-notice"><p>Hồ sơ đã có phiên bản mới. Kiểm tra nội dung đang lưu trước khi áp dụng bản nháp.</p><details><summary>Xem nội dung đã lưu mới nhất</summary>{['diagnosis','actions_taken','verification'].map(key=><p className="work-preserve" key={key}>{fieldLabels[key]}: {data.record?.[key]||'Chưa ghi nhận'}</p>)}</details>{draft.template_key===data.template_key&&<button className="button secondary" onClick={()=>setDraft({...draft,version:data.record?.version||0})}>Giữ bản nháp và dùng phiên bản mới</button>}<button className="button secondary" onClick={()=>{setDraft(draftFrom(data));setDirty(false);}}>Dùng hồ sơ đã lưu</button></div>}
  <form onSubmit={save}>
   <fieldset disabled={busy||!data.can_edit}>
    <label>Quy trình kiểm tra<select value={draft.template_key} disabled={Boolean(data.record)} onChange={e=>{const key=e.target.value;setDraft({...draft,template_key:key,checks:data.templates[key].checks.map(check=>({key:check.key,result:'TODO',note:''}))});setDirty(true);}}>{Object.entries(data.templates).map(([key,value])=><option value={key} key={key}>{value.name}</option>)}</select></label>
    {!data.record&&<small>Chọn quy trình trước khi lưu lần đầu. Mọi bước bắt đầu ở trạng thái chưa thực hiện.</small>}
    <div className="work-fields">{stageFields[stage].map(key=><label key={key}>{fieldLabels[key]}{['location','asset_label'].includes(key)?<input maxLength={160} value={draft[key]} onChange={e=>change(key,e.target.value)}/>:<textarea maxLength={4000} rows={key==='public_summary'?3:4} value={draft[key]} onChange={e=>change(key,e.target.value)}/>}</label>)}</div>
    {stage==='verification'&&<p className="work-hint">Chỉ ghi các bước đã kiểm tra thực tế. Nội dung bàn giao là bản nháp; khi ghi nhận đã xử lý, bạn xác nhận nội dung gửi công khai. Không tự sao chép ghi chú kỹ thuật hoặc tin nhắn nội bộ.</p>}
    <div className="work-checklist">{template.checks.filter(check=>check.stage===stage).map(definition=>{const result=draft.checks.find(check=>check.key===definition.key);return <div key={definition.key} className="work-check"><label htmlFor={id+definition.key}>{definition.label}{definition.required&&<small>Bắt buộc có kiểm chứng thực tế</small>}</label><select id={id+definition.key} aria-label={`Kết quả: ${definition.label}`} value={result.result} onChange={e=>change('checks',draft.checks.map(row=>row.key===definition.key?{...row,result:e.target.value}:row))}><option value="TODO">Chưa thực hiện</option><option value="DONE">Đã thực hiện</option>{!definition.required&&<option value="NOT_APPLICABLE">Không áp dụng</option>}</select><label>Ghi nhận cho bước: {definition.label}<input maxLength={800} value={result.note} placeholder={result.result==='NOT_APPLICABLE'?'Nêu lý do không áp dụng':'Kết quả quan sát hoặc bằng chứng'} onChange={e=>change('checks',draft.checks.map(row=>row.key===definition.key?{...row,note:e.target.value}:row))}/></label></div>;})}</div>
    {data.admin_override&&<label>Lý do Admin cập nhật thay kỹ thuật viên<input maxLength={1000} minLength={5} required value={draft.override_reason} onChange={e=>change('override_reason',e.target.value)}/></label>}
    <small>Không nhập mật khẩu, OTP, khóa API hoặc dữ liệu cá nhân không cần thiết.</small>
    <footer><span>{dirty?'Có thay đổi chưa lưu':data.readiness.ready?'Hồ sơ đã đủ điều kiện bàn giao':'Hồ sơ còn bước cần hoàn tất'}</span><button className="button primary" disabled={!dirty||busy}>Lưu hồ sơ xử lý</button></footer>
   </fieldset>
  </form>
  {!data.readiness.ready&&data.required&&<details className="work-requirements"><summary>Cần hoàn tất trước khi ghi nhận đã xử lý</summary><ul>{data.readiness.missing.map((text,index)=><li key={index}>{text}</li>)}</ul></details>}
  <details className="work-journal"><summary>Nhật ký công việc nội bộ ({entries.length}{more?'+':''})</summary>
   {data.can_edit&&<form onSubmit={sendEntry}><label>Loại ghi nhận<select value={entry.entry_type} onChange={e=>setEntry({...entry,entry_type:e.target.value,id:crypto.randomUUID()})}>{Object.entries(entryLabels).filter(([key])=>key!=='RECORD_UPDATED').map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><label>Nội dung nhật ký<textarea required minLength={5} maxLength={4000} value={entry.body} onChange={e=>setEntry({...entry,body:e.target.value,id:crypto.randomUUID()})}/></label><button className="button secondary" disabled={busy||!entry.body.trim()}>Ghi nhật ký nội bộ</button></form>}
   {!entries.length&&<p>Chưa có ghi nhận công việc.</p>}{entries.map(row=><article key={row.id}><header><strong>{entryLabels[row.entry_type]||'Cập nhật'}</strong><small>{row.author_name} · {new Date(row.created_at).toLocaleString('vi-VN')}</small></header><p className="work-preserve">{row.body}</p></article>)}
   {more&&<button className="button secondary" disabled={busy} onClick={async()=>{setBusy(true);try{const page=await apiClient(endpoint+'?before_id='+entries.at(-1).id);setEntries(current=>[...current,...page.entries.filter(row=>!current.some(existing=>existing.id===row.id))]);setMore(page.has_more);}catch(failure){setError(failure.message);}finally{setBusy(false);}}}>Tải ghi nhận cũ hơn</button>}
  </details>
 </section>;
}
