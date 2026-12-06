import {useEffect,useRef,useState} from 'react';

export function useToolWorker() {
  const job=useRef(null),mounted=useRef(true);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  function cancel() {
    if(!job.current)return;
    job.current.worker.onmessage=null;job.current.worker.onerror=null;
    job.current.worker.terminate();clearTimeout(job.current.timer);
    job.current.resolve(null);job.current=null;
    if(mounted.current)setBusy(false);
  }
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;cancel();};},[]);
  async function run(kind,input) {
    cancel();setError('');
    if(typeof Worker==='undefined'){setError('Trình duyệt không hỗ trợ Web Worker. Hãy dùng trình duyệt khác để chạy công cụ an toàn.');return null;}
    setBusy(true);
    return new Promise(resolve=>{
      let worker;
      try{worker=new Worker(new URL('./toolbox.worker.js',import.meta.url),{type:'module'});}catch{setBusy(false);setError('Không mở được worker. Kiểm tra chính sách trình duyệt.');resolve(null);return;}
      const finish=(result,error)=>{worker.terminate();clearTimeout(job.current?.timer);job.current=null;if(mounted.current){setBusy(false);setError(error||'');}resolve(result||null);};
      const timer=setTimeout(()=>finish(null,'Tác vụ vượt thời gian cho phép và đã dừng. Rút gọn nội dung hoặc biểu thức.'),kind==='checksum'?10000:1500);
      job.current={worker,timer,resolve};
      worker.onmessage=event=>finish(event.data.result,event.data.error);
      worker.onerror=()=>finish(null,'Worker gặp lỗi và đã dừng. Kiểm tra nội dung rồi thử lại.');
      try{worker.postMessage({kind,input});}catch{finish(null,'Không chuyển được dữ liệu vào worker. Chọn lại nội dung.');}
    });
  }
  return {run,cancel,busy,error};
}
