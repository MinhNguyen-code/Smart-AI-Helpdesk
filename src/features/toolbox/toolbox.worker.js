import {analyzeLog,formatJson,sha256File,testRegex,textDiff} from './toolboxLogic.js';
self.onmessage = async event => {
  const {kind,input} = event.data;
  try {
    const jobs = {log:()=>analyzeLog(input.text),json:()=>formatJson(input.text),regex:()=>testRegex(input.pattern,input.flags,input.text),diff:()=>textDiff(input.before,input.after),checksum:()=>sha256File(input.file)};
    if (!Object.hasOwn(jobs,kind)) throw new Error('Công cụ không được hỗ trợ.');
    self.postMessage({result:await jobs[kind]()});
  } catch(error) { self.postMessage({error:error.message}); }
};
