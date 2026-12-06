import {useEffect,useMemo,useRef,useState} from 'react';
import {passwordAssessment} from './toolboxLogic';
import {useToolWorker} from './useToolWorker';

export function Result({children}) {return <div className="tool-result" role="status">{typeof children==='string'?<pre>{children}</pre>:children}</div>;}
export const localSource='Tính toán cục bộ';
export const measuredSource='Đo thực tế trong trình duyệt';
export const userSource='Người dùng xác nhận';

export function ConnectionTool({record}) {
  const [endpoint,setEndpoint]=useState('/api/v1/health'),[result,setResult]=useState(null),[busy,setBusy]=useState(false);
  const task=useRef(null);
  useEffect(()=>()=>task.current?.abort(),[]);
  async function check(){
    task.current?.abort();const controller=new AbortController();task.current=controller;
    setBusy(true);setResult(null);const rows=[];
    try{
      for(let i=0;i<3;i++){
        if(controller.signal.aborted)break;
        const start=performance.now(),timeout=setTimeout(()=>controller.abort(),5000);
        try{
          const response=await fetch(endpoint,{cache:'no-store',credentials:'omit',signal:controller.signal});
          await response.arrayBuffer();
          rows.push({status:response.status,ms:Math.round((performance.now()-start)*10)/10});
          // A deliberate quota or service failure is not a reason to add load.
          if(!response.ok)break;
        }catch{rows.push({error:controller.signal.aborted?'Đã dừng hoặc quá hạn 5 giây':'Không kết nối được'});break;}
        finally{clearTimeout(timeout);}
      }
      if(task.current!==controller)return;
      const detail=`Endpoint: ${endpoint}\n${rows.map((row,i)=>`Lần ${i+1}: ${row.error||`HTTP ${row.status} · ${row.ms} ms`}`).join('\n')}\nThời gian HTTP từ trình duyệt, gồm server/proxy; không phải ping ICMP hoặc tốc độ Internet.`;
      setResult(detail);record('connection','Kết nối HTTP và thời gian phản hồi',detail,measuredSource);
    }finally{if(task.current===controller)setBusy(false);}
  }
  return <><p>Gửi tối đa 3 yêu cầu không cache tới endpoint cùng nguồn được phép. Không kiểm tra URL tùy ý hoặc truy cập mạng nội bộ.</p><label>Endpoint<select value={endpoint} disabled={busy} onChange={e=>{setEndpoint(e.target.value);setResult(null);}}><option value="/api/v1/health">API · Health</option><option value="/api/v1/ready">API · Database readiness</option><option value="/theme-init.js">Website · Tệp tĩnh cùng nguồn</option></select></label><div className="tool-actions"><button className="button primary" disabled={busy} onClick={check}>{busy?'Đang đo…':'Kiểm tra HTTP & đo phản hồi'}</button>{busy&&<button className="button secondary" onClick={()=>task.current?.abort()}>Dừng kiểm tra</button>}</div>{result&&<Result>{result}</Result>}</>;
}

export function SystemTool({record,compatibility=false}) {
  const [result,setResult]=useState(null);
  function check(){
    const rows=compatibility?{
      'Secure context':window.isSecureContext,'Web Crypto SHA-256':Boolean(globalThis.crypto?.subtle),
      'Camera/Micro API':Boolean(navigator.mediaDevices?.getUserMedia),'Web Audio':Boolean(window.AudioContext||window.webkitAudioContext),
      'Web Worker':typeof Worker!=='undefined','Fullscreen':Boolean(document.fullscreenEnabled),
      'Clipboard API':Boolean(navigator.clipboard),'File API':typeof File!=='undefined',
    }:{
      'User agent (browser tự báo)':navigator.userAgent,'Ngôn ngữ':navigator.language,
      'Timezone':Intl.DateTimeFormat().resolvedOptions().timeZone,'Viewport':`${innerWidth} × ${innerHeight} CSS px`,
      'Màn hình (browser tự báo)':`${screen.width} × ${screen.height} CSS px`,'Pixel ratio':devicePixelRatio,
      'Logical processors (gợi ý)':navigator.hardwareConcurrency??'Không hỗ trợ',
      'Device memory GiB (gợi ý làm tròn)':navigator.deviceMemory??'Không hỗ trợ',
      'Online hint':navigator.onLine?'Có kết nối interface; chưa chứng minh Internet':'Browser báo offline',
    };
    const detail=Object.entries(rows).map(([key,value])=>`${key}: ${typeof value==='boolean'?(value?'Hỗ trợ':'Không hỗ trợ'):value}`).join('\n')+
      '\nKhông truy cập model CPU, serial, ổ đĩa, driver hoặc cấu hình OS đầy đủ. Hỗ trợ API không đồng nghĩa quyền đã được cấp.';
    setResult(detail);record(compatibility?'compatibility':'system',compatibility?'Khả năng tương thích trình duyệt':'Thông tin browser và hệ thống được phép',detail,measuredSource);
  }
  return <><p>{compatibility?'Kiểm tra các API cần cho Toolbox trên trình duyệt hiện tại.':'Chỉ đọc thông tin browser cho phép; một số giá trị là gợi ý có thể bị làm tròn hoặc thay đổi vì quyền riêng tư.'}</p><button className="button primary" onClick={check}>Đọc {compatibility?'khả năng tương thích':'thông tin trình duyệt'}</button>{result&&<Result>{result}</Result>}</>;
}

const keyboardRows=[['Escape','F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','F12'],['Backquote',...'1234567890'.split('').map(x=>'Digit'+x),'Minus','Equal','Backspace'],['Tab',...'QWERTYUIOP'.split('').map(x=>'Key'+x),'BracketLeft','BracketRight','Backslash'],['CapsLock',...'ASDFGHJKL'.split('').map(x=>'Key'+x),'Semicolon','Quote','Enter'],['ShiftLeft',...'ZXCVBNM'.split('').map(x=>'Key'+x),'Comma','Period','Slash','ShiftRight'],['ControlLeft','MetaLeft','AltLeft','Space','AltRight','MetaRight','ControlRight','ArrowLeft','ArrowUp','ArrowDown','ArrowRight']];
export function KeyboardTool({record}) {
  const [keys,setKeys]=useState([]),[active,setActive]=useState(false),[last,setLast]=useState('');
  return <><p>Nhấn vào vùng kiểm tra rồi bấm từng phím. Tab và Esc luôn được phép rời vùng; phím tắt hệ điều hành có thể không được browser nhận. Chỉ ghi mã phím, không ghi ký tự bạn gõ.</p><div className="keyboard-test" tabIndex={0} role="group" aria-label="Vùng kiểm tra bàn phím" onFocus={()=>setActive(true)} onBlur={()=>setActive(false)} onKeyDown={e=>{
    if(!['Tab','Escape'].includes(e.code))e.preventDefault();
    setLast(e.code);if(e.code)setKeys(current=>current.includes(e.code)?current:[...current,e.code].slice(0,150));
  }}><strong>{active?'Đang nhận phím':'Chọn vùng này để bắt đầu'}</strong><span aria-live="polite">Mã phím gần nhất: {last||'Chưa nhận'}</span><div aria-hidden="true">{keyboardRows.map((row,i)=><div className="keyboard-row" key={i}>{row.map(code=><kbd key={code} className={keys.includes(code)?'tested':''}>{code.replace(/^Key|^Digit/,'').replace('Left',' L').replace('Right',' R')}</kbd>)}</div>)}</div></div><div className="tool-actions"><button className="button secondary" onClick={()=>{setKeys([]);setLast('');}}>Xóa phím đã thử</button><button className="button primary" disabled={!keys.length} onClick={()=>record('keyboard','Bàn phím',`Đã nhận ${keys.length} mã phím: ${keys.join(', ')}. Các phím khác chưa kiểm tra; phím tắt có thể bị OS giữ lại.`,measuredSource)}>Ghi kết quả bàn phím</button></div></>;
}

export function MediaTool({record,kind}) {
  const video=useRef(null),resources=useRef({}),generation=useRef(0),recordRef=useRef(record);
  recordRef.current=record;
  const [running,setRunning]=useState(false),[waiting,setWaiting]=useState(false),[error,setError]=useState(''),[level,setLevel]=useState(0),[sampled,setSampled]=useState(false);
  const camera=kind==='camera',title=camera?'Webcam':'Microphone';
  function stop(publish=true,update=true){
    generation.current++;const r=resources.current;resources.current={};
    clearTimeout(r.timer);cancelAnimationFrame(r.frame);
    r.stream?.getTracks().forEach(track=>{track.onended=null;track.stop();});r.context?.close().catch(()=>{});
    if(video.current)video.current.srcObject=null;
    if(publish&&r.stream){
      const detail=camera?`Đã mở luồng camera${r.settings?.width?` ${r.settings.width}×${r.settings.height}`:''}. Chất lượng hình ảnh cần người dùng xác nhận.`:
        `Đã lấy ${r.samples||0} mẫu mức tín hiệu. Peak RMS: ${r.samples?r.peak.toFixed(4):'chưa đo'}. Không ghi/lưu hoặc tải audio. Mức tín hiệu không chứng minh âm thanh rõ.`;
      recordRef.current(kind,title,detail,measuredSource);
    }
    if(update){setRunning(false);setWaiting(false);setLevel(0);}
  }
  useEffect(()=>{
    const hide=()=>{if(document.hidden)stop();};document.addEventListener('visibilitychange',hide);
    return()=>{document.removeEventListener('visibilitychange',hide);stop(false,false);};
  },[]);
  async function start(){
    stop(false);const token=++generation.current;setError('');setSampled(false);setWaiting(true);
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw new Error('Trình duyệt chưa hỗ trợ media hoặc trang không ở secure context.');
      const stream=await navigator.mediaDevices.getUserMedia(camera?{video:true,audio:false}:{video:false,audio:true});
      if(token!==generation.current){stream.getTracks().forEach(track=>track.stop());return;}
      const r={stream,settings:stream.getTracks()[0].getSettings(),peak:0,samples:0};resources.current=r;
      if(camera){if(video.current){video.current.srcObject=stream;await video.current.play();}}
      else{
        const Context=window.AudioContext||window.webkitAudioContext;if(!Context)throw new Error('Không hỗ trợ Web Audio để đo microphone.');
        const context=new Context();r.context=context;await context.resume();
        if(token!==generation.current)return;
        const analyser=context.createAnalyser();analyser.fftSize=2048;
        context.createMediaStreamSource(stream).connect(analyser);const samples=new Uint8Array(analyser.fftSize);let last=0;
        const measure=now=>{
          if(resources.current!==r)return;
          if(now-last>100){analyser.getByteTimeDomainData(samples);const rms=Math.sqrt(samples.reduce((sum,n)=>sum+((n-128)/128)**2,0)/samples.length);r.peak=Math.max(r.peak,rms);r.samples++;setLevel(Math.min(100,Math.round(rms*400)));last=now;}
          r.frame=requestAnimationFrame(measure);
        };r.frame=requestAnimationFrame(measure);
      }
      if(token!==generation.current)return;
      stream.getTracks().forEach(track=>{track.onended=()=>stop();});
      r.timer=setTimeout(()=>stop(),camera?60000:10000);setRunning(true);setWaiting(false);setSampled(true);
    }catch(failure){if(token!==generation.current)return;stop(false);setError(failure.name==='NotAllowedError'?'Bạn chưa cho phép truy cập. Kiểm tra quyền camera/micro trong trình duyệt.':failure.name==='NotFoundError'?'Không tìm thấy thiết bị phù hợp.':failure.message||'Không mở được thiết bị.');}
  }
  return <><p>{camera?'Camera chỉ hiển thị trực tiếp trong trang, tự dừng sau 60 giây.':'Đo mức tín hiệu trong 10 giây khi bạn nói. Không ghi âm, không phát lại và không tải dữ liệu lên server.'} Thiết bị dừng khi bạn kết thúc, rời công cụ hoặc ẩn tab.</p>{camera?<video className="tool-video" ref={video} autoPlay playsInline muted aria-label="Xem trước webcam"/>:<div className="micro-level"><label>Mức tín hiệu hiện tại<progress max="100" value={level}/></label><span>{running?`${level}/100 · thang hiển thị tương đối`:'Chưa đo hoặc đã dừng'}</span></div>}<div className="tool-actions"><button className="button primary" disabled={running||waiting} onClick={start}>Bật {title}</button><button className="button secondary" disabled={!running&&!waiting} onClick={()=>stop()}>{waiting?'Hủy chờ quyền':'Dừng thiết bị & ghi kết quả'}</button>{camera&&sampled&&<button className="button secondary" onClick={()=>record('camera-confirm','Webcam · quan sát', 'Người dùng xác nhận nhìn thấy hình ảnh bình thường.',userSource)}>Tôi thấy hình ảnh bình thường</button>}</div>{waiting&&<p role="status">Đang chờ quyền thiết bị…</p>}{error&&<p className="alert" role="alert">{error}</p>}</>;
}

export function SpeakerTool({record}) {
  const ref=useRef(null),[played,setPlayed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  function stop(){const r=ref.current;ref.current=null;r?.oscillator?.stop();r?.context?.close().catch(()=>{});}
  useEffect(()=>{const hide=()=>{if(document.hidden){stop();setBusy(false);}};document.addEventListener('visibilitychange',hide);return()=>{document.removeEventListener('visibilitychange',hide);stop();};},[]);
  async function play(){
    setError('');setBusy(true);setPlayed(false);
    try{
      const Context=window.AudioContext||window.webkitAudioContext;if(!Context)throw new Error('Không hỗ trợ Web Audio.');
      const context=new Context();const state={context};ref.current=state;await context.resume();if(ref.current!==state)return;
      const oscillator=context.createOscillator(),gain=context.createGain();state.oscillator=oscillator;
      oscillator.frequency.value=440;gain.gain.setValueAtTime(.04,context.currentTime);gain.gain.exponentialRampToValueAtTime(.001,context.currentTime+.9);
      oscillator.connect(gain);gain.connect(context.destination);oscillator.onended=()=>{if(ref.current===state){ref.current=null;context.close().catch(()=>{});setBusy(false);setPlayed(true);}};
      oscillator.start();oscillator.stop(context.currentTime+1);
    }catch(failure){stop();setError(failure.message);setBusy(false);}
  }
  return <><p>Giảm âm lượng trước khi thử. Phát một âm 440 Hz mức nhỏ trong 1 giây. Bạn xác nhận có nghe được hay không; browser không tự biết loa hoạt động tốt.</p><button className="button primary" onClick={play} disabled={busy}>{busy?'Đang phát…':'Phát âm kiểm tra'}</button>{played&&<div className="tool-actions"><button className="button secondary" onClick={()=>record('speaker','Loa','Người dùng nghe được âm kiểm tra 440 Hz.',userSource)}>Tôi nghe được âm</button><button className="button secondary" onClick={()=>record('speaker','Loa','Người dùng chưa nghe được âm; cần kiểm tra volume, output device và quyền.',userSource)}>Tôi không nghe được</button></div>}{error&&<p role="alert" className="alert">{error}</p>}</>;
}

const colors=[['Trắng','#fff'],['Đen','#000'],['Đỏ','#f00'],['Xanh lá','#0f0'],['Xanh dương','#00f'],['Xám','#808080']];
export function ScreenTool({record}) {
  const ref=useRef(null),[open,setOpen]=useState(false),[color,setColor]=useState(0),[seen,setSeen]=useState([]),[error,setError]=useState('');
  useEffect(()=>{if(open){ref.current?.showModal();setSeen(current=>current.includes(color)?current:[...current,color]);}else ref.current?.close();},[open,color]);
  function close(){if(document.fullscreenElement===ref.current)document.exitFullscreen().catch(()=>{});setOpen(false);}
  return <><p>Quan sát từng mẫu màu tĩnh để tìm điểm bất thường. Đây là kiểm tra bằng mắt, không tự phát hiện dead pixel hoặc xác minh chất lượng màn hình.</p><button className="button primary" onClick={()=>setOpen(true)}>Mở mẫu màu màn hình</button>{seen.length>0&&<div className="tool-actions"><button className="button secondary" onClick={()=>record('screen','Màn hình',`Đã mở ${seen.length}/6 mẫu màu. Người dùng chưa thấy bất thường trên các mẫu đã xem; các mẫu khác chưa kiểm tra.`,userSource)}>Các mẫu đã xem chưa thấy bất thường</button><button className="button secondary" onClick={()=>record('screen','Màn hình',`Đã mở ${seen.length}/6 mẫu màu. Người dùng thấy điểm bất thường; cần IT xác minh.`,userSource)}>Tôi thấy điểm bất thường</button></div>}<dialog ref={ref} className="screen-dialog" onCancel={e=>{e.preventDefault();close();}} style={{background:colors[color][1],color:[0,3].includes(color)?'#000':'#fff'}} aria-label="Mẫu màu kiểm tra màn hình"><div className="screen-controls"><strong>Mẫu {colors[color][0]} · {color+1}/6</strong><p>Quan sát vùng màu. Esc để đóng.</p><div className="tool-actions">{colors.map(([label],i)=><button key={label} onClick={()=>setColor(i)} aria-pressed={color===i}>{label}</button>)}</div><div className="tool-actions">{document.fullscreenEnabled&&<button onClick={()=>ref.current.requestFullscreen().catch(()=>setError('Không mở được fullscreen.'))}>Toàn màn hình</button>}<button onClick={close}>Đóng mẫu màu</button></div>{error&&<p role="alert">{error}</p>}</div></dialog></>;
}

export function ChecksumTool({record}) {
  const [file,setFile]=useState(null),[result,setResult]=useState(null),[expected,setExpected]=useState('');
  const {run,busy,error}=useToolWorker();
  async function check(){setResult(null);const data=await run('checksum',{file});if(data){setResult(data);record('checksum','SHA-256 File Checksum',`${data.name}\n${data.bytes} bytes\nSHA-256: ${data.sha256}`,localSource);}}
  const validExpected=/^[0-9a-f]{64}$/i.test(expected.trim());
  return <><p>Chọn file tối đa 32 MiB. SHA-256 được tính trong worker tại máy bạn; nội dung file không rời browser. Hash chỉ giúp đối chiếu tính toàn vẹn, không xác nhận file an toàn.</p><label>File cần tính<input type="file" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]||null);setResult(null);}}/></label><label>SHA-256 đối chiếu (tùy chọn)<input maxLength={64} value={expected} onChange={e=>setExpected(e.target.value)} placeholder="64 ký tự hexadecimal"/></label><button className="button primary" disabled={!file||busy} onClick={check}>{busy?'Đang tính…':'Tính SHA-256'}</button>{error&&<p className="alert" role="alert">{error}</p>}{result&&<Result><strong>{result.name} · {result.bytes} bytes</strong><pre>{result.sha256}</pre>{expected&&<p>{!validExpected?'Hash đối chiếu phải gồm 64 ký tự hex.':expected.trim().toLowerCase()===result.sha256?'Hash trùng khớp.':'Hash khác nhau.'}</p>}</Result>}</>;
}

export function PasswordTool({record}) {
  const [password,setPassword]=useState('');const result=useMemo(()=>passwordAssessment(password),[password]);
  return <><p>Đánh giá bằng quy tắc cục bộ, không gửi hoặc lưu mật khẩu. Bạn có thể dùng chuỗi thử nghiệm thay cho mật khẩu đang sử dụng.</p><label>Chuỗi cần đánh giá<input type="password" autoComplete="new-password" spellCheck={false} maxLength={1024} value={password} onChange={e=>setPassword(e.target.value)}/></label><Result><strong>{result.level} · {result.length} ký tự</strong><ul>{result.suggestions.map(text=><li key={text}>{text}</li>)}</ul></Result><div className="tool-actions"><button className="button secondary" onClick={()=>setPassword('')}>Xóa chuỗi</button><button className="button primary" disabled={!password} onClick={()=>record('password','Độ mạnh mật khẩu (không chứa mật khẩu)',`${result.length} ký tự · ${result.level}. Heuristic cục bộ, không kiểm dữ liệu rò rỉ.`,localSource)}>Chỉ ghi nhận đánh giá</button></div></>;
}
