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
    if(path === '/api/agent-internal/events')return {ok:true,body:new ReadableStream({start(controller){streamController=controller;}})};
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
  streamController.enqueue(new TextEncoder().encode('data: '+JSON.stringify({editorId:'editor',job:{kind:'command',id:'write',epoch:'epoch',deadline:Date.now()+10000,request:{type:'text.replace'}}})+'\n\n'));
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
    fetchImpl:async(path,options={})=>{if(path === '/api/agent-internal/events')return {ok:true,body:new ReadableStream({start(c){streamController=c;}})};if(path.endsWith('/results'))receipts.push(JSON.parse(options.body));return {ok:true};},onError:error=>{throw error;}});
  listeners.get('message')({origin:'http://engine',source:plugin,data:{type:'oo-agent-ready',epoch:'e',nonce:'n',capabilities:['read']}});client.start();
  await new Promise(resolve=>setImmediate(resolve));
  for(const id of ['large','small'])streamController.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({editorId:'editor',job:{kind:'query',id,epoch:'e',deadline:Date.now()+5000,request:{type:'read'}}})}\n\n`));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(receipts[0].error?.code,'RESULT_SIZE');
  assert.equal(receipts[1].result.text,'small');
  client.dispose();streamController.close();
});

test('six clients share one stream and dispose independently', async () => {
  const listeners = new Set();
  const requests = [];
  const delivered = [];
  let writer;
  const host = {
    addEventListener(type, cb) { if (type === 'message') listeners.add(cb); },
    removeEventListener(type, cb) { if (type === 'message') listeners.delete(cb); },
  };
  const fetchImpl = async (path, options) => {
    requests.push({ path, options });
    if (path === '/api/agent-internal/events') {
      return { ok: true, body: new ReadableStream({ start(controller) { writer = controller; } }) };
    }
    return { ok: true };
  };
  const clients = [];
  for (let i = 0; i < 6; i++) {
    const editorId = String(i);
    const client = createAgentClient({
      host, fetchImpl, engineOrigin: 'http://engine',
      bootstrap: { editorId, token: 'token-' + i, nonce: 'nonce-' + i, epoch: 'epoch-' + i },
      onError(error) { throw error; },
    });
    const plugin = { postMessage(job) {
      delivered.push(editorId);
      for (const listener of listeners) listener({
        origin: 'http://engine', source: plugin,
        data: { type: 'oo-agent-result', nonce: 'nonce-' + i, epoch: 'epoch-' + i, id: job.id, result: { data: {} } },
      });
    } };
    for (const listener of listeners) listener({
      origin: 'http://engine', source: plugin,
      data: { type: 'oo-agent-ready', nonce: 'nonce-' + i, epoch: 'epoch-' + i, capabilities: ['read'] },
    });
    client.start();
    clients.push(client);
  }
  await new Promise(resolve => setImmediate(resolve));
  const streamRequests = requests.filter(r => r.path === '/api/agent-internal/events');
  assert.equal(streamRequests.length, 1);
  const registrations = requests.filter(r => r.path.endsWith('/ready'));
  assert.equal(registrations.length, 6);
  const channel = streamRequests[0].options.headers['x-onlyoffice-channel'];
  assert.ok(channel);
  assert.ok(registrations.every(r => r.options.headers['x-onlyoffice-channel'] === channel));
  clients[0].dispose();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(streamRequests[0].options.signal.aborted, false);
  assert.equal(requests.filter(r => r.path.endsWith('/disconnect')).length, 1);
  writer.enqueue(new TextEncoder().encode('data: ' + JSON.stringify({
    editorId: '5', job: { kind: 'query', id: 'read', epoch: 'epoch-5', deadline: Date.now() + 3000, request: { type: 'read' } },
  }) + '\n\n'));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(delivered, ['5']);
  for (const client of clients.slice(1)) client.dispose();
  assert.equal(streamRequests[0].options.signal.aborted, true);
  writer.close();
});
