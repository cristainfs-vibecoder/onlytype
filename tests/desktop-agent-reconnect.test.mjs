import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../desktop/agent-plugin.js',import.meta.url),'utf8');
const flush=async()=>{for(let i=0;i<30;i++)await Promise.resolve();};
test('bridge reconnect backs off to sixty seconds, resets after success and preserves one editor lifetime',async()=>{
  const timers=[],handlers={},instances=[];let succeeds=false;
  const cx={AbortController,crypto:{randomUUID:()=> 'fixed-lifetime'},console:{error(){}},
    setTimeout(fn,delay){const timer={fn,delay};timers.push(timer);return timer;},clearTimeout(timer){if(timer)timer.cleared=true;},
    Asc:{plugin:{}},window:{desktopAgentConfig:{origin:'http://fixture',secret:'fixture'},parent:{Asc:{editor:{isDocumentModified:()=>false}},AscDesktopEditor:{LocalFileGetSourcePath:()=>'/fixture.docx'}},addEventListener:(event,fn)=>handlers[event]=fn},
    fetch:async(url,options)=>{if(url.endsWith('/connect')){instances.push(JSON.parse(options.body).instanceId);if(!succeeds)throw Error('offline');return {ok:true,json:async()=>({editorId:'e',epoch:'epoch'})};}if(url.endsWith('/poll'))throw Error('poll failed');return {ok:true,json:async()=>({})};}};
  vm.runInNewContext(source,cx);const running=cx.Asc.plugin.init();
  try {
    for(const expected of [5000,10000,20000,40000,60000,60000]){await flush();assert.equal(timers.at(-1).delay,expected);timers.at(-1).fn();}
    succeeds=true;await flush();assert.equal(timers.at(-1).delay,5000);
    assert.equal(new Set(instances).size,1);
  } finally {handlers.pagehide();timers.at(-1)?.fn();await running;}
});

test('pagehide while disconnect is pending cannot schedule a new retry timer',async()=>{
 const timers=[],handlers={};let disconnect;
 const response=value=>({ok:true,json:async()=>value});
 const cx={AbortController,crypto:{randomUUID:()=> 'fixed-lifetime'},console:{error(){}},setTimeout(fn,delay){const timer={fn,delay};timers.push(timer);return timer;},clearTimeout(){},Asc:{plugin:{}},
  window:{desktopAgentConfig:{origin:'http://fixture',secret:'fixture'},parent:{Asc:{editor:{isDocumentModified:()=>false}},AscDesktopEditor:{LocalFileGetSourcePath:()=>'/fixture.docx'}},addEventListener:(name,fn)=>handlers[name]=fn},
  fetch:async(url,options)=>{if(url.endsWith('/connect'))return response({editorId:'e',epoch:'epoch'});if(url.endsWith('/poll'))throw Error('poll failed');if(url.endsWith('/disconnect')&&!options.keepalive)return new Promise(resolve=>disconnect=()=>resolve(response({})));return response({});}};
 vm.runInNewContext(source,cx);const running=cx.Asc.plugin.init();
 try{await flush();assert.equal(typeof disconnect,'function');handlers.pagehide();disconnect();await flush();assert.equal(timers.length,0);}
 finally{timers.at(-1)?.fn();await running;}
});
