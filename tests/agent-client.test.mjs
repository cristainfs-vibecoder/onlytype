import test from 'node:test';
import assert from 'node:assert/strict';
const { createAgentClient } = await import('../public/agent-client.mjs').catch(() => ({}));

test('browser executor refuses messages from another origin or source and saves only after native acknowledgement', async () => {
  assert.equal(typeof createAgentClient,'function','O cliente do editor precisa existir');
  const listeners=new Map(), receipts=[], order=[];
  let streamController;
  const host={ addEventListener:(name,fn)=>listeners.set(name,fn), removeEventListener:(name)=>listeners.delete(name) };
  const bootstrap={editorId:'editor',epoch:'epoch',nonce:'nonce',token:'token'};
  const plugin={ postMessage(message,origin) {
    assert.equal(origin,'http://engine');
    order.push('native');
    queueMicrotask(()=>listeners.get('message')({origin:'http://engine',source:plugin,data:{type:'oo-agent-result',nonce:'nonce',epoch:'epoch',id:message.id,result:{execution:'applied',changed:true}}}));
  }};
  const fetchImpl=async(path,options={})=>{
    if(path.endsWith('/events'))return {ok:true,body:new ReadableStream({start(controller){streamController=controller;}})};
    if(path.endsWith('/results'))receipts.push(JSON.parse(options.body));
    return {ok:true,json:async()=>({accepted:true})};
  };
  const client=createAgentClient({bootstrap,engineOrigin:'http://engine',host,fetchImpl,
    registerChanges:async()=>{order.push('dirty');return {version:7};},saveOriginal:async()=>{order.push('saved');},onError:error=>{throw error;}});
  const hello={type:'oo-agent-ready',nonce:'nonce',epoch:'epoch',capabilities:['text.replace']};
  listeners.get('message')({origin:'http://foreign',source:plugin,data:hello});
  client.start(); await new Promise(resolve=>setImmediate(resolve));
  assert.equal(streamController,undefined);
  listeners.get('message')({origin:'http://engine',source:plugin,data:hello});
  await new Promise(resolve=>setImmediate(resolve));
  listeners.get('message')({origin:'http://engine',source:{},data:{...hello,type:'oo-agent-result',id:'write',result:{execution:'applied',changed:true}}});
  assert.deepEqual(order,[]);
  streamController.enqueue(new TextEncoder().encode('data: '+JSON.stringify({kind:'command',id:'write',epoch:'epoch',deadline:Date.now()+10000,request:{type:'text.replace'}})+'\n\n'));
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(order,['native','dirty','saved']);
  assert.equal(receipts[0].targetVersion,7);
  assert.equal(receipts[0].execution,'applied');
  assert.equal(receipts[1].save,'saved');
  client.dispose(); streamController.close();
  assert.equal(listeners.size,0);
});

test('oversized native query output returns a bounded error and leaves the stream usable',async()=>{
  assert.equal(typeof createAgentClient,'function');
  const listeners=new Map(),receipts=[];let streamController;
  const host={addEventListener:(n,f)=>listeners.set(n,f),removeEventListener:n=>listeners.delete(n)};
  const plugin={postMessage(job){queueMicrotask(()=>listeners.get('message')({origin:'http://engine',source:plugin,data:{type:'oo-agent-result',epoch:'e',nonce:'n',id:job.id,result:{data:{text:job.id==='large'?'a'.repeat(70000):'small'}}}}));}};
  const client=createAgentClient({bootstrap:{editorId:'editor',epoch:'e',nonce:'n',token:'t'},engineOrigin:'http://engine',host,
    fetchImpl:async(path,options={})=>{if(path.endsWith('/events'))return {ok:true,body:new ReadableStream({start(c){streamController=c;}})};if(path.endsWith('/results'))receipts.push(JSON.parse(options.body));return {ok:true};},onError:error=>{throw error;}});
  listeners.get('message')({origin:'http://engine',source:plugin,data:{type:'oo-agent-ready',epoch:'e',nonce:'n',capabilities:['read']}});client.start();
  await new Promise(resolve=>setImmediate(resolve));
  for(const id of ['large','small'])streamController.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({kind:'query',id,epoch:'e',deadline:Date.now()+5000,request:{type:'read'}})}\n\n`));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(receipts[0].error?.code,'RESULT_SIZE');
  assert.equal(receipts[1].result.text,'small');
  client.dispose();streamController.close();
});
