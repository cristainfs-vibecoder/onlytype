import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles('bin/onlyoffice-files');
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { mkdtemp, rm, readFile, rename, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { createServer } from 'node:http';
import { sign } from '../server/security.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createApp } from '../server/app.mjs';
import { docx } from './helpers.mjs';
const contract = await import('../shared/agent-contract.mjs').catch(() => ({}));
const hash = await import('../shared/agent-fingerprint.mjs').catch(() => ({}));

test('target fingerprints include Unicode, structure and formatting', () => {
  assert.equal(typeof hash.fingerprint, 'function', 'A impressão digital precisa existir');
  for (const value of ['', 'abc', 'ação 🌳', JSON.stringify({ text: 'A', bold: true }), 'x'.repeat(2000)]) {
    assert.equal(hash.fingerprint(value), createHash('sha256').update(value).digest('hex'));
  }
});

test('typed requests reject arbitrary execution, extra arguments and invalid ranges', () => {
  assert.equal(typeof contract.validateRequest, 'function', 'O contrato compartilhado precisa existir');
  for (const value of [null, [], { type: 'eval', code: 'Api.GetDocument().SetText("x")' },
    { type: 'text.replace', target: {}, start: 3, end: 2, text: 'x' },
    { type: 'read', limit: 10000 }, { type: 'read', path: '/etc/passwd' }]) {
    assert.throws(() => contract.validateRequest(value));
  }
  assert.deepEqual(contract.validateRequest({ type: 'read', limit: 20 }), { type: 'read', limit: 20 });
});

async function fixture(context,options={}) {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-agent-'));
  let app;
  context.after(async () => {
    if(app){app.server.closeAllConnections();await new Promise(resolve=>app.server.close(resolve));await app.agent.close();}
    await rm(root,{recursive:true,force:true});
  });
  app = await createApp({ root: join(root, 'data'), jwtSecret: 'engine', secret: 'browser',...options });
  await app.listen(0);
  const original = await docx(root, 'ficticio.docx', 'Texto fictício.');
  const session = await app.store.open(original);
  const headers = () => ({ authorization: `Bearer ${app.agent.secret}`, 'content-type': 'application/json' });
  const request = (path, body, extra = {}) => fetch(app.origin + '/api/agent/v1' + path, {
    method: body === undefined ? 'GET' : 'POST', headers: { ...headers(), ...extra }, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { root, app, session, original, request };
}

test('agent authentication is separate; offline reads do not expose a stale file as live content', { skip }, async context => {
  const { app, session, request, original } = await fixture(context);
  assert.ok(app.agent, 'A ponte precisa oferecer a API de automação');
  const endpoint = `${app.origin}/api/agent/v1/documents`;
  for (const authorization of [undefined, 'Bearer browser']) {
    assert.equal((await fetch(endpoint, { headers: authorization ? { authorization } : {} })).status, 401);
  }
  assert.equal((await request('/documents', undefined, { origin: 'https://outside.example' })).status, 403);
  const listing = await (await request('/documents')).json();
  assert.equal(listing.documents[0].id, session.id);
  assert.deepEqual(listing.documents[0].editors, []);
  const before = await readFile(original);
  const response = await request(`/documents/${session.id}/queries`, { type: 'read' });
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error, 'EDITOR_OFFLINE');
  assert.deepEqual(await readFile(original), before);
});

test('ambiguous editors require selection and commands deduplicate durably without storing text', { skip }, async context => {
  const { app, session, request, root } = await fixture(context);
  assert.ok(app.agent, 'O registro de executores precisa existir');
  const first = app.agent.bootstrap(session, app.origin, 'http://127.0.0.1');
  const second = app.agent.bootstrap(session, app.origin, 'http://127.0.0.1');
  const sent = [];
  app.agent.connect(first.editorId, first.token, event => sent.push(event));
  app.agent.connect(second.editorId, second.token, () => {});
  const body = { type: 'text.replace', target: { epoch: first.epoch, path: [0], fingerprint: 'a'.repeat(64) }, start: 0, end: 1, text: 'CONFIDENTIAL_TEST_CONTENT' };
  const base = `/documents/${session.id}/commands`;
  assert.equal((await request(base, body, { 'idempotency-key': 'same-command' })).status, 409);
  body.editorId = first.editorId;
  const accepted = await (await request(base, body, { 'idempotency-key': 'same-command' })).json();
  assert.equal(accepted.execution, 'pending');
  const repeated = await (await request(base, body, { 'idempotency-key': 'same-command' })).json();
  assert.equal(repeated.id, accepted.id);
  assert.equal(sent.length, 1);
  assert.equal((await request(base, { ...body, text: 'different' }, { 'idempotency-key': 'same-command' })).status, 409);
  const journal = await readFile(join(root, 'data', 'agent', 'commands', accepted.id + '.json'), 'utf8');
  assert.ok(!journal.includes('CONFIDENTIAL_TEST_CONTENT'));
  const restored = new app.agent.constructor({ root: join(root, 'data', 'agent'), store: app.store });
  await restored.init();
  context.after(() => restored.close());
  assert.equal(restored.command(accepted.id).execution, 'unknown');
  assert.equal(sent.length, 1);
});

test('save receipts cannot confirm a version that has not reached the original', { skip }, async context => {
  const { app, session, request } = await fixture(context);
  assert.ok(app.agent);
  const editor = app.agent.bootstrap(session, app.origin, 'http://127.0.0.1');
  const events = [];
  app.agent.connect(editor.editorId, editor.token, event => events.push(event));
  const job = await (await request(`/documents/${session.id}/commands`, {
    type: 'text.replace', editorId: editor.editorId,
    target: { epoch: editor.epoch, path: [0], fingerprint: 'a'.repeat(64) }, start: 0, end: 1, text: 'X',
  }, { 'idempotency-key': 'save-test' })).json();
  const dirty = await app.store.dirty(session.id);
  await app.agent.result(editor.editorId, editor.token, { id: job.id, execution: 'applied', targetVersion: dirty.version, result: { changed: true } });
  await assert.rejects(app.agent.result(editor.editorId, editor.token, { id: job.id, save: 'saved' }), { code: 'SAVE_UNCONFIRMED' });
  assert.equal(app.agent.command(job.id).save, 'pending');
  await app.agent.result(editor.editorId, editor.token, { id: job.id, save: 'failed', error: { code: 'SAVE_FAILED', message: 'Falhou' } });
  const resumed = await (await request(`/commands/${job.id}/save`, {})).json();
  assert.equal(resumed.execution, 'applied');
  assert.equal(events.at(-1).kind, 'save');
  assert.equal(events.filter(event => event.kind === 'command').length, 1);
});

test('concurrent retries dispatch once; disconnected writes stay unknown and block new edits', { skip },async context=>{
  const {app,session,request}=await fixture(context);
  const editor=app.agent.bootstrap(session,app.origin,'http://127.0.0.1'),sent=[];
  const disconnect=app.agent.connect(editor.editorId,editor.token,event=>sent.push(event));
  const body={type:'text.insert',editorId:editor.editorId,target:{epoch:editor.epoch,path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'X'};
  const responses=await Promise.all(Array.from({length:5},()=>request(`/documents/${session.id}/commands`,body,{'idempotency-key':'concurrent-key'}).then(r=>r.json())));
  assert.equal(new Set(responses.map(value=>value.id)).size,1);assert.equal(sent.length,1);
  await disconnect();
  assert.equal(app.agent.command(responses[0].id).execution,'unknown');
  const second=app.agent.bootstrap(session,app.origin,'http://127.0.0.1');app.agent.connect(second.editorId,second.token,()=>{});
  const response=await request(`/documents/${session.id}/commands`,{...body,editorId:second.editorId,target:{...body.target,epoch:second.epoch}},{'idempotency-key':'a-different-key'});
  assert.equal((await response.json()).error,'EXECUTION_UNKNOWN');
});

test('capability discovery reflects the connected executor and malformed receipts do not complete jobs', { skip },async context=>{
  const {app,session,request}=await fixture(context);
  const editor=app.agent.bootstrap(session,app.origin,'http://127.0.0.1');
  app.agent.editor(editor.editorId).capabilities=['read'];app.agent.connect(editor.editorId,editor.token,()=>{});
  const response=await (await request(`/documents/${session.id}/capabilities`)).json();
  assert.deepEqual(Object.keys(response.operations),['read']);
  await assert.rejects(app.agent.result(editor.editorId,editor.token,{id:null,result:{}}),{code:'INVALID_ARGUMENT'});
});

test('physical confirmation is monotonic and retains a partial execution error', { skip },async context=>{
  const {app,session,request,original}=await fixture(context);
  const editor=app.agent.bootstrap(session,app.origin,'http://127.0.0.1');app.agent.connect(editor.editorId,editor.token,()=>{});
  const job=await (await request(`/documents/${session.id}/commands`,{type:'text.insert',target:{epoch:editor.epoch,path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'X'},{'idempotency-key':'monotonic-save'})).json();
  const dirty=await app.store.dirty(session.id);
  await app.agent.result(editor.editorId,editor.token,{id:job.id,execution:'partial',targetVersion:dirty.version,error:{code:'NATIVE_PARTIAL',message:'Segunda parte recusada.'}});
  const ticket=await app.store.beginSave(session.id);
  await app.store.accept(session.id,session.key,{key:session.key,status:6,forcesavetype:0,userdata:JSON.stringify(ticket)},await readFile(original));
  await app.agent.result(editor.editorId,editor.token,{id:job.id,save:'saved'});
  assert.equal(app.agent.command(job.id).error?.code,'NATIVE_PARTIAL');
  await app.agent.result(editor.editorId,editor.token,{id:job.id,save:'failed',error:{code:'NETWORK',message:'Resposta perdida.'}});
  assert.equal(app.agent.command(job.id).save,'saved');
});

test('a late reply to an expired query does not retire a healthy executor', { skip },async context=>{
  const {app,session}=await fixture(context);
  const editor=app.agent.bootstrap(session,app.origin,'http://127.0.0.1'),sent=[];
  app.agent.connect(editor.editorId,editor.token,event=>sent.push(event));
  context.mock.timers.enable({apis:['setTimeout']});
  const operation=app.agent.query(session.id,{type:'read'});
  const rejection=assert.rejects(operation,{code:'EDITOR_TIMEOUT'});
  context.mock.timers.tick(15000);await rejection;
  await app.agent.result(editor.editorId,editor.token,{id:sent[0].id,result:{blocks:[]}});
  assert.equal(app.agent.select(session.id).editorId,editor.editorId);
  context.mock.timers.reset();
});

test('failure of the agent journal cannot invalidate a physically completed callback', { skip },async context=>{
  let bytes;
  const engine=createServer((_request,response)=>response.end(bytes));
  await new Promise(resolve=>engine.listen(0,'127.0.0.1',resolve));
  context.after(()=>new Promise(resolve=>engine.close(resolve)));
  const origin=`http://127.0.0.1:${engine.address().port}`;
  const {app,session,request,original,root}=await fixture(context,{engineOrigin:origin});bytes=await readFile(original);
  const editor=app.agent.bootstrap(session,app.origin,origin);app.agent.connect(editor.editorId,editor.token,()=>{});
  const job=await(await request(`/documents/${session.id}/commands`,{type:'text.insert',target:{epoch:editor.epoch,path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'X'},{'idempotency-key':'journal-failure'})).json();
  const dirty=await app.store.dirty(session.id);
  await app.agent.result(editor.editorId,editor.token,{id:job.id,execution:'applied',targetVersion:dirty.version});
  const ticket=await app.store.beginSave(session.id),folder=join(root,'data/agent/commands');
  await rename(folder,folder+'.backup');await writeFile(folder,'blocked');
  let status,payload,state;
  try {
    const body={key:session.key,status:6,forcesavetype:0,userdata:JSON.stringify(ticket),url:origin+'/cache/files/ficticio'};
    const response=await fetch(`${app.origin}/bridge/${session.id}/${session.key}/callback?cap=${session.capability}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...body,token:sign(body,'engine')})});
    status=response.status;payload=await response.json();state=app.store.status(session.id);
  } finally {await rm(folder,{force:true});await rename(folder+'.backup',folder);}
  assert.equal(status,200);assert.deepEqual(payload,{error:0});assert.equal(state.error,null);
  assert.equal(app.store.get(session.id).committed,dirty.version);
});

test('journal writes preserve request order even when the older rename is slower', { skip },async context=>{
  const {app,session,request,root}=await fixture(context);
  const editor=app.agent.bootstrap(session,app.origin,'http://127.0.0.1');app.agent.connect(editor.editorId,editor.token,()=>{});
  const accepted=await(await request(`/documents/${session.id}/commands`,{type:'text.insert',target:{epoch:editor.epoch,path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'X'},{'idempotency-key':'journal-order'})).json();
  const nativeRename=fs.rename;
  const mock=context.mock.method(fs,'rename',async(...args)=>{
    if(String(args[1]).endsWith(accepted.id+'.json')){
      const data=JSON.parse(await readFile(args[0]));if(data.save==='failed')await new Promise(resolve=>setTimeout(resolve,50));
    }
    return nativeRename(...args);
  });syncBuiltinESMExports();
  try {
    const job=app.agent.jobs.get(accepted.id);
    await Promise.all([app.agent.persist({...job,save:'failed'}),app.agent.persist({...job,save:'saved'})]);
    assert.equal(JSON.parse(await readFile(join(root,'data/agent/commands',accepted.id+'.json'))).save,'saved');
  } finally {mock.mock.restore();syncBuiltinESMExports();}
});

test('six editors receive separately authenticated commands on one browser event stream', { skip }, async context => {
  const { app, session } = await fixture(context);
  const channel = 'a'.repeat(64);
  const headers = { authorization: 'Bearer browser', 'content-type': 'application/json' };
  const stream = await fetch(app.origin + '/api/agent-internal/events', {
    headers: { ...headers, 'x-onlyoffice-channel': channel }, signal: AbortSignal.timeout(3000),
  });
  assert.equal(stream.status, 200);
  context.after(() => stream.body.cancel().catch(() => {}));
  const reader = stream.body.getReader();
  context.after(() => reader.cancel().catch(() => {}));
  const decoder = new TextDecoder();
  assert.match(decoder.decode((await reader.read()).value), /connected/);
  const editors = Array.from({ length: 6 }, () => app.agent.bootstrap(session, app.origin, 'http://127.0.0.1'));
  const request = (editor, action, token = editor.token) => fetch(
    app.origin + '/api/agent-internal/executors/' + editor.editorId + '/' + action,
    { method: 'POST', headers: { ...headers, 'x-onlyoffice-channel': channel, 'x-onlyoffice-executor': token },
      body: JSON.stringify(action === 'ready' ? { capabilities: ['read'] } : {}) },
  );
  assert.equal((await request(editors[0], 'ready', editors[1].token)).status, 403);
  for (const editor of editors) assert.equal((await request(editor, 'ready')).status, 200);
  assert.equal(app.agent.capabilities(session.id).editors.length, 6);
  app.agent.editor(editors[5].editorId).send({ kind: 'query', id: 'fixture' });
  const message = JSON.parse(decoder.decode((await reader.read()).value).trim().slice(6));
  assert.deepEqual(message, { editorId: editors[5].editorId, job: { kind: 'query', id: 'fixture' } });
  assert.equal((await request(editors[0], 'disconnect')).status, 200);
  assert.equal(app.agent.capabilities(session.id).editors.length, 5);
  await reader.cancel();
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(app.agent.capabilities(session.id).editors.length, 0);
});

test('link commands validate URL bounds and preserve the original input', () => {
  const target = {epoch:'test',path:[0],fingerprint:'a'.repeat(64)};
  const url = 'HTTPS://Example.org/with%20space?key=A%2fb&hash=AbC+%26#part';
  for (const type of ['link.insert','link.update']) {
    const request = {type,target,start:0,end:2,url};
    assert.equal(contract.validateRequest(request,'command').url,url);
    for (const invalid of ['javascript:alert(1)','file:///tmp/doc','https:example.org',' https://example.org','https://example.org/x\n','https://[invalid]','https://example.org/\\path','https://example.org/'+'x'.repeat(2083)]) {
      assert.throws(() => contract.validateRequest({...request,url:invalid},'command'),{code:'INVALID_ARGUMENT'});
    }
  }
  for (const type of ['link.insert','link.update','link.delete']) {
    const request = {type,target,start:1,end:1,...(type==='link.delete'?{}:{url})};
    assert.throws(() => contract.validateRequest(request,'command'),{code:'INVALID_RANGE'});
  }
  assert.equal(contract.validateRequest({type:'link.delete',target,start:1,end:2},'command').type,'link.delete');
});

test('link validation works without the optional String.isWellFormed runtime method', () => {
  const module = new URL('../shared/agent-contract.mjs',import.meta.url).href;
  const {status,stderr} = spawnSync(process.execPath,['--input-type=module','-e',`
    import assert from 'node:assert/strict';
    import {validateRequest} from ${JSON.stringify(module)};
    delete String.prototype.isWellFormed;
    const url = 'https://Example.org/🌳?hash=A%2B%20C';
    const request = {type:'link.insert',target:{epoch:'test',path:[0],fingerprint:'a'.repeat(64)},start:0,end:2,url,screenTip:'Ver 🌳'};
    assert.equal(validateRequest(request,'command').url,url);
    for (const invalid of [{url:url+String.fromCharCode(0xD800)},{screenTip:String.fromCharCode(0xDC00)}]) {
      assert.throws(() => validateRequest({...request,...invalid},'command'),{code:'INVALID_ARGUMENT'});
    }
  `],{encoding:'utf8'});
  assert.equal(status,0,stderr);
});
