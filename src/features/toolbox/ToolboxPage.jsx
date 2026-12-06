import {useCallback,useEffect,useRef,useState} from 'react';
import {Activity,ArrowLeft,Camera,CheckCheck,Code2,FileCheck,FileText,GitCompare,Hash,Keyboard,LockKeyhole,Mic,Monitor,Network,Search,ShieldCheck,Volume2,Wrench,Clock3} from 'lucide-react';
import {ChecksumTool,ConnectionTool,KeyboardTool,MediaTool,PasswordTool,ScreenTool,SpeakerTool,SystemTool} from './SmartTools';
import {ErrorLookup,SubnetTool,TextTool,TimestampTool} from './TechnicalTools';
import ReportBuilder from './ReportBuilder';
import {useToolboxSession} from '../../components/ToolboxSessionProvider';
import './toolbox.css';
import {Link,useSearchParams} from 'react-router-dom';

const smart=[
 ['connection','Kết nối & phản hồi HTTP','Kiểm tra endpoint được phép, đo 3 lượt phản hồi.',Activity,'Kết nối'],
 ['system','Thông tin trình duyệt','Thông tin hệ thống trong giới hạn browser.',Monitor,'Trình duyệt'],
 ['keyboard','Kiểm tra bàn phím','Nhận mã phím và xem phím đã thử.',Keyboard,'Thiết bị'],
 ['camera','Kiểm tra webcam','Xem hình trực tiếp, không ghi hình.',Camera,'Thiết bị'],
 ['microphone','Kiểm tra microphone','Đo mức tín hiệu, không lưu audio.',Mic,'Thiết bị'],
 ['speaker','Kiểm tra loa','Phát âm nhỏ và xác nhận đã nghe.',Volume2,'Thiết bị'],
 ['screen','Kiểm tra màn hình','Quan sát sáu mẫu màu tĩnh.',Monitor,'Thiết bị'],
 ['compatibility','Tương thích trình duyệt','Kiểm API hỗ trợ và secure context.',CheckCheck,'Trình duyệt'],
 ['checksum','SHA-256 File Checksum','Tính hash file tại máy, tối đa 32 MiB.',FileCheck,'An toàn'],
 ['password','Độ mạnh mật khẩu','Đánh giá cục bộ, không lưu chuỗi nhập.',LockKeyhole,'An toàn'],
 ['report','Báo cáo hỗ trợ','Chọn kết quả, xem trước và chia sẻ.',FileText,'Báo cáo'],
];
const technicalTools=[
 ['subnet','IPv4 Subnet Calculator','Network, broadcast và dải host /0–/32.',Network,'Mạng'],
 ['cidr','IP/CIDR Calculator','Chuẩn hóa CIDR, mask và binary IPv4.',Hash,'Mạng'],
 ['log','Log Analyzer','Đếm mức lỗi và cụm mã 4xx–5xx.',Activity,'Phân tích'],
 ['json','JSON Formatter/Validator','Kiểm cấu trúc JSON, định dạng cục bộ.',Code2,'Phân tích'],
 ['regex','Regex Tester','Chạy Regex trong worker có timeout.',Search,'Phân tích'],
 ['diff','Configuration/Text Diff','So sánh dòng, tối đa 500 dòng mỗi bên.',GitCompare,'Phân tích'],
 ['checksum','File Checksum','SHA-256 tại máy, đối chiếu hash.',FileCheck,'An toàn'],
 ['timestamp','Timestamp Converter','Unix/ISO, UTC và giờ Việt Nam.',Clock3,'Chuyển đổi'],
 ['report','Technical Report Builder','Kết quả chọn lọc, bản nháp hoặc hồ sơ IT.',FileText,'Báo cáo'],
 ['lookup','Error Lookup','Tra nguồn hướng dẫn hiện có, có phiên bản.',Search,'Tri thức'],
];

export default function ToolboxPage({technical=false,user,url,preview}) {
  const [params,setParams]=useSearchParams();
  const [active,setActive]=useState(null),[query,setQuery]=useState(''),[group,setGroup]=useState('Tất cả');
  const {rows,setRows,notes,setNotes,setDraftReport,getReportAttemptId}=useToolboxSession();
  const heading=useRef(null);
  useEffect(()=>{heading.current?.focus();},[active,technical]);
  useEffect(()=>{const requested=params.get('tool');setActive((technical?technicalTools:smart).some(([id])=>id===requested)?requested:null);setQuery('');setGroup('Tất cả');},[technical,params.get('tool')]);
  const record=useCallback((id,title,detail,source)=>setRows(current=>[...current.filter(row=>row.id!==id),{id,title,detail:detail.slice(0,4000),source,at:new Date().toISOString(),selected:false}].slice(-30)),[]);
  const catalog=technical?technicalTools:smart;
  const entry=catalog.find(([id])=>id===active);
  const matches=catalog.filter(([,title,description,,category])=>(group==='Tất cả'||group===category)&&`${title} ${description}`.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi')));
  let content=null;
  if(active==='connection')content=<ConnectionTool record={record}/>;
  else if(['system','compatibility'].includes(active))content=<SystemTool record={record} compatibility={active==='compatibility'}/>;
  else if(active==='keyboard')content=<KeyboardTool record={record}/>;
  else if(['camera','microphone'].includes(active))content=<MediaTool record={record} kind={active}/>;
  else if(active==='speaker')content=<SpeakerTool record={record}/>;
  else if(active==='screen')content=<ScreenTool record={record}/>;
  else if(active==='checksum')content=<ChecksumTool record={record}/>;
  else if(active==='password')content=<PasswordTool record={record}/>;
  else if(['subnet','cidr'].includes(active))content=<SubnetTool record={record} cidr={active==='cidr'}/>;
  else if(['log','json','regex','diff'].includes(active))content=<TextTool kind={active} record={record}/>;
  else if(active==='timestamp')content=<TimestampTool record={record}/>;
  else if(active==='lookup')content=<ErrorLookup record={record}/>;
  const reportProps={rows,setRows,notes,setNotes,setDraftReport,getReportAttemptId,url,user,preview};
  return <div className="toolbox-page"><header className="toolbox-header"><div><small>{technical?'KHÔNG GIAN KỸ THUẬT':'TỰ KIỂM TRA & CHUẨN BỊ HỖ TRỢ'}</small><h1>{technical?'Bộ công cụ kỹ thuật':'Bộ công cụ IT'}</h1><p>{technical?'Tính toán, phân tích và lưu bằng chứng cho công việc hỗ trợ.':'Kiểm tra thiết bị và kết nối, chuẩn bị thông tin hữu ích cho đội IT.'}</p></div><span className="toolbox-emblem"><Wrench size={26}/></span></header>
    {params.get('from')==='diagnostics'&&<Link className="tool-back" to={url('/diagnostics')}>← Trở lại chẩn đoán · giữ kết quả đang làm</Link>}
    <div className="tool-privacy"><ShieldCheck size={19}/><span>Xử lý tại trình duyệt. Bạn chọn kết quả trước khi chia sẻ; không tự gửi file, mật khẩu, camera hoặc microphone.</span></div>
    <div className={`toolbox-layout ${active==='report'?'report-only':''}`}><div className="toolbox-main">
      {entry?<><button className="tool-back" onClick={()=>{setActive(null);setParams(current=>{const next=new URLSearchParams(current);next.delete('tool');return next;},{replace:true});}}><ArrowLeft size={16}/>Tất cả công cụ</button><section className="tool-panel" key={`${technical}:${active}`} aria-label={entry[1]}><header><small>{entry[4]}</small><h2 tabIndex={-1} ref={heading}>{entry[1]}</h2></header>{active==='report'?<ReportBuilder {...reportProps} expanded/>:content}</section></>:<><div className="tool-catalog-filters"><label className="tool-search"><Search size={17}/><input type="search" maxLength={100} aria-label="Tìm công cụ" placeholder="Tìm công cụ…" value={query} onChange={e=>setQuery(e.target.value)}/></label><div className="tool-groups" aria-label="Nhóm công cụ">{['Tất cả',...new Set(catalog.map(row=>row[4]))].map(category=><button key={category} aria-pressed={group===category} onClick={()=>setGroup(category)}>{category}</button>)}</div></div><div className="tool-grid">{matches.map(([id,title,description,Icon,category])=><button className="tool-card" key={id} onClick={()=>setActive(id)}><span className="tool-card-icon"><Icon size={21}/></span><span><small>{category}</small><strong>{title}</strong><span>{description}</span></span><span className="tool-card-arrow" aria-hidden="true">→</span></button>)}</div>{!matches.length&&<p className="tool-empty">Không có công cụ phù hợp. Thử từ khóa hoặc nhóm khác.</p>}</>}
    </div>{active!=='report'&&<aside><ReportBuilder {...reportProps}/><button className="tool-open-report" onClick={()=>setActive('report')}>Mở trình tạo báo cáo đầy đủ →</button></aside>}</div>
  </div>;
}
