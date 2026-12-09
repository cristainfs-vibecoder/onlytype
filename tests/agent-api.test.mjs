import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { AgentService } from '../server/agent.mjs';
import * as contract from '../shared/agent-contract.mjs';
import * as hash from '../shared/agent-fingerprint.mjs';

async function fixture(context) {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-agent-'));
  const session = { id: '00000000-0000-0000-0000-000000000001', key: 'fixture', version: 0, committed: 0 };
  const store = { sessions: new Map([[session.id, session]]), get: () => session };
  const agent = new AgentService({ root, store });
  context.after(async () => { await agent.close(); await rm(root, { recursive: true, force: true }); });
  await agent.init();
  return { root, agent, session, store };
}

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

test('agent authentication has a separate secret and rejects foreign origins and hosts', async context => {
  const { agent } = await fixture(context);
  const origin = 'http://127.0.0.1:47617';
  const headers = { host: new URL(origin).host, authorization: `Bearer ${agent.secret}` };
  assert.doesNotThrow(() => agent.authorize({ headers }, origin));
  for (const authorization of [undefined, 'Bearer browser']) {
    assert.throws(() => agent.authorize({ headers: { ...headers, authorization } }, origin), { code: 'UNAUTHORIZED' });
  }
  for (const patch of [{ origin: 'https://outside.example' }, { host: 'outside.example' }, { 'sec-fetch-site': 'cross-site' }]) {
    assert.throws(() => agent.authorize({ headers: { ...headers, ...patch } }, origin), { code: 'FORBIDDEN' });
  }
});

test('offline queries never return stored document content', async context => {
  const { agent, session } = await fixture(context);
  await assert.rejects(agent.query(session.id, { type: 'read' }), { code: 'EDITOR_OFFLINE' });
});

test('ambiguous editors require selection and commands deduplicate durably without storing text', async context => {
  const { agent, session, root, store } = await fixture(context);
  const first = agent.bootstrap(session, 'file://', 'http://127.0.0.1');
  const second = agent.bootstrap(session, 'file://', 'http://127.0.0.1');
  const sent = [];
  agent.connect(first.editorId, first.token, event => sent.push(event));
  agent.connect(second.editorId, second.token, () => {});
  const body = { type: 'text.replace', target: { epoch: first.epoch, path: [0], fingerprint: 'a'.repeat(64) }, start: 0, end: 1, text: 'CONFIDENTIAL_TEST_CONTENT' };
  await assert.rejects(agent.submit(session.id, body, 'same-command'), { code: 'AMBIGUOUS_EDITOR' });
  body.editorId = first.editorId;
  const accepted = await agent.submit(session.id, body, 'same-command');
  assert.equal(accepted.execution, 'pending');
  const repeated = await agent.submit(session.id, body, 'same-command');
  assert.equal(repeated.id, accepted.id);
  assert.equal(sent.length, 1);
  await assert.rejects(agent.submit(session.id, { ...body, text: 'different' }, 'same-command'), { code: 'IDEMPOTENCY_CONFLICT' });
  const journal = await readFile(join(root, 'commands', accepted.id + '.json'), 'utf8');
  assert.ok(!journal.includes('CONFIDENTIAL_TEST_CONTENT'));
  const restored = new agent.constructor({ root, store });
  await restored.init();
  context.after(() => restored.close());
  assert.equal(restored.command(accepted.id).execution, 'unknown');
  assert.equal(sent.length, 1);
});

test('save receipts cannot confirm a version that has not reached the original', async context => {
  const { agent, session } = await fixture(context);
  const editor = agent.bootstrap(session, 'file://', 'http://127.0.0.1');
  const events = [];
  agent.connect(editor.editorId, editor.token, event => events.push(event));
  const job = await agent.submit(session.id, {
    type: 'text.replace', editorId: editor.editorId,
    target: { epoch: editor.epoch, path: [0], fingerprint: 'a'.repeat(64) }, start: 0, end: 1, text: 'X',
  }, 'save-test');
  const dirty = { version: ++session.version };
  await agent.result(editor.editorId, editor.token, { id: job.id, execution: 'applied', targetVersion: dirty.version, result: { changed: true } });
  await assert.rejects(agent.result(editor.editorId, editor.token, { id: job.id, save: 'saved' }), { code: 'SAVE_UNCONFIRMED' });
  assert.equal(agent.command(job.id).save, 'pending');
  await agent.result(editor.editorId, editor.token, { id: job.id, save: 'failed', error: { code: 'SAVE_FAILED', message: 'Falhou' } });
  const resumed = await agent.resumeSave(job.id);
  assert.equal(resumed.execution, 'applied');
  assert.equal(events.at(-1).kind, 'save');
  assert.equal(events.filter(event => event.kind === 'command').length, 1);
});

test('concurrent retries dispatch once; disconnected writes stay unknown and block new edits', async context=>{
  const {agent,session}=await fixture(context);
  const editor=agent.bootstrap(session,'file://','http://127.0.0.1'),sent=[];
  const disconnect=agent.connect(editor.editorId,editor.token,event=>sent.push(event));
  const body={type:'text.insert',editorId:editor.editorId,target:{epoch:editor.epoch,path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'X'};
  const responses=await Promise.all(Array.from({length:5},()=>agent.submit(session.id,body,'concurrent-key')));
  assert.equal(new Set(responses.map(value=>value.id)).size,1);assert.equal(sent.length,1);
  await disconnect();
  assert.equal(agent.command(responses[0].id).execution,'unknown');
  const second=agent.bootstrap(session,'file://','http://127.0.0.1');agent.connect(second.editorId,second.token,()=>{});
  await assert.rejects(agent.submit(session.id,{...body,editorId:second.editorId,target:{...body.target,epoch:second.epoch}},'a-different-key'),{code:'EXECUTION_UNKNOWN'});
});

test('capability discovery reflects the connected executor and malformed receipts do not complete jobs', async context=>{
  const {agent,session}=await fixture(context);
  const editor=agent.bootstrap(session,'file://','http://127.0.0.1');
  agent.editor(editor.editorId).capabilities=['read'];agent.connect(editor.editorId,editor.token,()=>{});
  const response=agent.capabilities(session.id);
  assert.deepEqual(Object.keys(response.operations),['read']);
  await assert.rejects(agent.result(editor.editorId,editor.token,{id:null,result:{}}),{code:'INVALID_ARGUMENT'});
});

test('physical confirmation is monotonic and retains a partial execution error', async context=>{
  const {agent,session}=await fixture(context);
  const editor=agent.bootstrap(session,'file://','http://127.0.0.1');agent.connect(editor.editorId,editor.token,()=>{});
  const job=await agent.submit(session.id,{type:'text.insert',target:{epoch:editor.epoch,path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'X'},'monotonic-save');
  const dirty={version:++session.version};
  await agent.result(editor.editorId,editor.token,{id:job.id,execution:'partial',targetVersion:dirty.version,error:{code:'NATIVE_PARTIAL',message:'Segunda parte recusada.'}});
  session.committed=dirty.version;
  await agent.result(editor.editorId,editor.token,{id:job.id,save:'saved'});
  assert.equal(agent.command(job.id).error?.code,'NATIVE_PARTIAL');
  await agent.result(editor.editorId,editor.token,{id:job.id,save:'failed',error:{code:'NETWORK',message:'Resposta perdida.'}});
  assert.equal(agent.command(job.id).save,'saved');
});

test('a late reply to an expired query does not retire a healthy executor', async context=>{
  const {agent,session}=await fixture(context);
  const editor=agent.bootstrap(session,'file://','http://127.0.0.1'),sent=[];
  agent.connect(editor.editorId,editor.token,event=>sent.push(event));
  context.mock.timers.enable({apis:['setTimeout']});
  const operation=agent.query(session.id,{type:'read'});
  const rejection=assert.rejects(operation,{code:'EDITOR_TIMEOUT'});
  context.mock.timers.tick(15000);await rejection;
  await agent.result(editor.editorId,editor.token,{id:sent[0].id,result:{blocks:[]}});
  assert.equal(agent.select(session.id).editorId,editor.editorId);
  context.mock.timers.reset();
});

test('journal writes preserve request order even when the older rename is slower', async context=>{
  const {agent,session,root}=await fixture(context);
  const editor=agent.bootstrap(session,'file://','http://127.0.0.1');agent.connect(editor.editorId,editor.token,()=>{});
  const accepted=await agent.submit(session.id,{type:'text.insert',target:{epoch:editor.epoch,path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'X'},'journal-order');
  const nativeRename=fs.rename;
  const mock=context.mock.method(fs,'rename',async(...args)=>{
    if(String(args[1]).endsWith(accepted.id+'.json')){
      const data=JSON.parse(await readFile(args[0]));if(data.save==='failed')await new Promise(resolve=>setTimeout(resolve,50));
    }
    return nativeRename(...args);
  });syncBuiltinESMExports();
  try {
    const job=agent.jobs.get(accepted.id);
    await Promise.all([agent.persist({...job,save:'failed'}),agent.persist({...job,save:'saved'})]);
    assert.equal(JSON.parse(await readFile(join(root,'commands',accepted.id+'.json'))).save,'saved');
  } finally {mock.mock.restore();syncBuiltinESMExports();}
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
