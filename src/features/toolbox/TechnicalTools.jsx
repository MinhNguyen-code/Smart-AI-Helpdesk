import {useState} from 'react';
import {apiClient} from '../../api/client';
import {convertTimestamp,subnetInfo} from './toolboxLogic';
import {useToolWorker} from './useToolWorker';
import {localSource,Result} from './SmartTools';

export function SubnetTool({record,cidr=false}) {
  const [value,setValue]=useState('192.168.1.10/24'),[result,setResult]=useState(null),[error,setError]=useState('');
  function check(e){e.preventDefault();try{const data=subnetInfo(value);setError('');setResult(data);record(cidr?'cidr':'subnet',cidr?'IP/CIDR':'IPv4 Subnet',JSON.stringify(data,null,2),localSource);}catch(failure){setResult(null);setError(failure.message);}}
  return <><p>{cidr?'Chuẩn hóa địa chỉ mạng CIDR, mask, wildcard và biểu diễn nhị phân IPv4.':'Tính network, broadcast và dải host; /31 theo point-to-point, /32 là một host. Không dò quét hay gửi gói mạng.'}</p><form onSubmit={check}><label>IPv4/CIDR<input maxLength={19} required value={value} onChange={e=>{setValue(e.target.value);setResult(null);}}/></label><button className="button primary">Tính {cidr?'CIDR':'subnet'}</button></form>{error&&<p className="alert" role="alert">{error}</p>}{result&&<Result><dl className="tool-facts">{Object.entries(result).filter(([key])=>cidr||key!=='binary').map(([key,value])=><div key={key}><dt>{({address:'Địa chỉ',cidr:'Mạng CIDR',prefix:'Prefix',netmask:'Subnet mask',wildcard:'Wildcard mask',network:'Network',lastAddress:'Địa chỉ cuối',broadcast:'Broadcast',firstHost:'Host đầu',lastHost:'Host cuối',totalAddresses:'Tổng địa chỉ',usableHosts:'Host khả dụng',binary:'IPv4 nhị phân',note:'Lưu ý'})[key]}</dt><dd>{value}</dd></div>)}</dl></Result>}</>;
}

const taskNames={log:'Phân tích log',json:'Định dạng JSON',regex:'Kiểm tra Regex',diff:'So sánh văn bản'};
export function TextTool({kind,record}) {
  const [text,setText]=useState(''),[after,setAfter]=useState(''),[pattern,setPattern]=useState(''),[flags,setFlags]=useState('gi'),[result,setResult]=useState(null);
  const {run,busy,error,cancel}=useToolWorker();
  const max=kind==='regex'||kind==='diff'?65536:131072;
  async function check(e){e.preventDefault();setResult(null);const data=await run(kind,{text,pattern,flags,before:text,after});if(!data)return;setResult(data);
    const detail=kind==='json'?data.summary:kind==='log'?JSON.stringify(data,null,2):kind==='regex'?`${data.matches.length}${data.limited?'+':''} kết quả khớp; pattern/input/matches không tự chia sẻ.`:`Thêm ${data.added} dòng, xóa ${data.removed} dòng. Nội dung cấu hình không tự chia sẻ.`;
    record(kind,taskNames[kind],detail,localSource);
  }
  return <><p>{kind==='log'?'Phân loại bằng từ khóa ERROR/WARN/INFO và đếm cụm 4xx/5xx; không xác định nguyên nhân tự động. Tối đa 128 KiB ký tự / 5000 dòng.':kind==='json'?'JSON.parse/format trong worker. Tối đa 128 KiB ký tự đầu vào, 512 KiB ký tự đầu ra. Không chạy JavaScript.':kind==='regex'?'Regex JavaScript chạy trong worker có giới hạn 1,5 giây, tối đa 200 matches. Pattern 500 ký tự; text 64 KiB ký tự. Không thực thi code.':'So sánh theo dòng bằng LCS trong worker. Tối đa 64 KiB ký tự / 500 dòng mỗi bên. Không thực thi cấu hình.'} Nội dung chỉ ở browser; báo cáo chỉ ghi tổng hợp.</p><form onSubmit={check}>
    {kind==='regex'&&<div className="tool-input-pair"><label>Biểu thức Regex<input maxLength={500} disabled={busy} value={pattern} onChange={e=>{setPattern(e.target.value);setResult(null);}} placeholder="Ví dụ: error|timeout" required/></label><label>Flags<input maxLength={7} disabled={busy} value={flags} onChange={e=>{setFlags(e.target.value);setResult(null);}}/></label></div>}
    <div className={kind==='diff'?'tool-input-pair':''}><label>{kind==='diff'?'Văn bản trước':'Nội dung đầu vào'}<textarea rows={10} maxLength={max} disabled={busy} value={text} spellCheck={false} onChange={e=>{setText(e.target.value);setResult(null);}} required={kind!=='diff'}/><small>{text.length.toLocaleString('vi-VN')}/{max.toLocaleString('vi-VN')} ký tự</small></label>{kind==='diff'&&<label>Văn bản sau<textarea rows={10} maxLength={max} disabled={busy} value={after} spellCheck={false} onChange={e=>{setAfter(e.target.value);setResult(null);}}/></label>}</div>
    <div className="tool-actions"><button className="button primary" disabled={busy}>{busy?'Đang xử lý…':taskNames[kind]}</button>{busy&&<button type="button" className="button secondary" onClick={cancel}>Dừng xử lý</button>}<button type="button" className="button secondary" onClick={()=>{cancel();setText('');setAfter('');setPattern('');setResult(null);}}>Xóa dữ liệu nhập</button></div>
  </form>{error&&<p className="alert" role="alert">{error}</p>}{result&&<Result>{kind==='json'?<><p>{result.summary}</p><pre>{result.text}</pre></>:kind==='diff'?<><p>Thêm {result.added} dòng · Xóa {result.removed} dòng</p><pre className="tool-diff">{result.rows.map((row,i)=><span className={row.type==='+'?'added':row.type==='-'?'removed':''} key={i}>{row.type} {row.text}{'\n'}</span>)}</pre></>:kind==='regex'?<><p>{result.matches.length}{result.limited?'+':''} kết quả · {result.note}</p><ol>{result.matches.map((match,i)=><li key={i}><code>offset {match.index}: {match.text||'(khớp rỗng)'}</code></li>)}</ol>{!result.matches.length&&<p>Không có kết quả khớp.</p>}</>:<pre>{JSON.stringify(result,null,2)}</pre>}</Result>}</>;
}

export function TimestampTool({record}) {
  const [value,setValue]=useState(''),[unit,setUnit]=useState('seconds'),[result,setResult]=useState(null),[error,setError]=useState('');
  function check(e){e.preventDefault();try{const data=convertTimestamp(value,unit);setResult(data);setError('');record('timestamp','Timestamp Converter',JSON.stringify(data,null,2),localSource);}catch(failure){setResult(null);setError(failure.message);}}
  return <><p>Nhập Unix timestamp với đơn vị rõ ràng hoặc ISO 8601 có timezone. Kết quả UTC và giờ Việt Nam, không đoán timezone từ chuỗi mơ hồ.</p><form onSubmit={check}><label>Timestamp hoặc ISO 8601<input required maxLength={80} placeholder="2026-12-03T10:00:00+07:00" value={value} onChange={e=>{setValue(e.target.value);setResult(null);}}/></label><label>Đơn vị khi nhập Unix<select value={unit} onChange={e=>{setUnit(e.target.value);setResult(null);}}><option value="seconds">Giây</option><option value="milliseconds">Mili giây</option></select></label><button className="button primary">Chuyển đổi thời gian</button></form>{error&&<p className="alert" role="alert">{error}</p>}{result&&<Result>{JSON.stringify(result,null,2)}</Result>}</>;
}

export function ErrorLookup({record}) {
  const [query,setQuery]=useState(''),[items,setItems]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function search(e){e.preventDefault();setBusy(true);setError('');try{
    const data=await apiClient('/knowledge?search='+encodeURIComponent(query.trim()));
    const hits=(data.items||[]).slice(0,12);
    setItems(hits);record('lookup','Tra cứu hướng dẫn lỗi',`Truy vấn do người dùng cung cấp: ${query.trim()}\n${hits.length?hits.map(row=>`${row.id} · phiên bản ${row.version} · ${row.title}`).join('\n'):'Không tìm thấy hướng dẫn trong nguồn hiện có.'}\nNguồn: Knowledge Base database, phiên bản đã xuất bản trong phạm vi quyền. Không kết luận nguyên nhân.`, 'Tra cứu nguồn tri thức nội bộ');
  }catch(failure){setError(failure.message);setItems(null);}finally{setBusy(false);}}
  return <><p>Tra theo từ khóa trong hướng dẫn nội bộ hiện có, kèm ID/phiên bản. Nguồn hiện tại còn nhỏ; chưa có cơ sở dữ liệu mã lỗi đầy đủ. Không gửi câu hỏi tới AI.</p><form onSubmit={search}><label>Từ khóa lỗi hoặc triệu chứng<input required minLength={2} maxLength={120} disabled={busy} value={query} onChange={e=>{setQuery(e.target.value);setItems(null);}} placeholder="Ví dụ: VPN, email, máy in"/></label><button className="button primary" disabled={busy}>{busy?'Đang tra cứu…':'Tra cứu hướng dẫn'}</button></form>{error&&<p className="alert" role="alert">{error}</p>}{items&&<Result>{!items.length?<p>Chưa có hướng dẫn phù hợp. Cung cấp mã lỗi/bằng chứng cho IT; không suy ra nguyên nhân từ việc không tìm thấy.</p>:items.map(row=><article key={row.id}><h3>{row.title}</h3><ol>{row.steps.map((text,i)=><li key={i}>{text}</li>)}</ol><small>Nguồn: {row.id} · {row.version}</small></article>)}</Result>}</>;
}
