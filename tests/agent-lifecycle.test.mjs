import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AgentService } from '../server/agent.mjs';

function service(context) {
  const session={id:'00000000-0000-0000-0000-000000000001',key:'fixture-key',version:1,committed:0};
  const store={sessions:new Map([[session.id,session]]),get:()=>session};
  const agent=new AgentService({root:'unused',store});
  context.after(()=>agent.close());
  return {agent,session};
}

test('closing editor connections releases their records and rejects old credentials',async context=>{
  const {agent,session}=service(context);
  let last;
  for(let i=0;i<4000;i++) {
    last=agent.bootstrap(session,'http://localhost:4351','http://localhost:8102');
    const disconnect=agent.connect(last.editorId,last.token,()=>{});
    await disconnect();
  }
  assert.equal(agent.editors.size,0);
  assert.throws(()=>agent.connect(last.editorId,last.token,()=>{}),{code:'STALE_EXECUTOR'});
});

test('a bootstrap that never connects expires; an active connection survives that deadline',async context=>{
  const {agent,session}=service(context);
  context.mock.timers.enable({apis:['setTimeout']});
  const abandoned=agent.bootstrap(session,'http://localhost:4351','http://localhost:8102');
  const active=agent.bootstrap(session,'http://localhost:4351','http://localhost:8102');
  agent.connect(active.editorId,active.token,()=>{});
  context.mock.timers.tick(180000);
  assert.equal(agent.editors.has(abandoned.editorId),false);
  assert.equal(agent.select(session.id).editorId,active.editorId);
  assert.throws(()=>agent.connect(abandoned.editorId,abandoned.token,()=>{}),{code:'STALE_EXECUTOR'});
});

test('retiring an editor keeps the durable idempotency record and blocks an unknown execution',async context=>{
  const {agent,session}=service(context);
  const editor=agent.bootstrap(session,'http://localhost:4351','http://localhost:8102');
  agent.connect(editor.editorId,editor.token,()=>{});
  // Persistence is covered by the filesystem tests; no I/O is needed for this transition.
  agent.persist=async()=>{};
  const request={type:'text.insert',target:{epoch:editor.epoch,path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'X'};
  const accepted=await agent.submit(session.id,request,'preserved-retired-key');
  await agent.disconnect(editor.editorId);
  assert.equal(agent.editors.size,0);
  assert.equal((await agent.submit(session.id,request,'preserved-retired-key')).id,accepted.id);
  assert.equal(agent.command(accepted.id).execution,'unknown');
  const next=agent.bootstrap(session,'http://localhost:4351','http://localhost:8102');
  agent.connect(next.editorId,next.token,()=>{});
  await assert.rejects(agent.submit(session.id,{...request,target:{...request.target,epoch:next.epoch}},'new-retired-key'),{code:'EXECUTION_UNKNOWN'});
  await assert.rejects(agent.result(editor.editorId,editor.token,{id:accepted.id,save:'saved'}),{code:'STALE_EXECUTOR'});
});

async function saving(context) {
  const {agent,session}=service(context);
  const root=await mkdtemp(join(tmpdir(),'onlyoffice-agent-lifecycle-'));
  agent.root=root;await agent.init();
  context.after(async()=>{await agent.close();await rm(root,{recursive:true,force:true});});
  const sent=[],editor=agent.bootstrap(session,'http://localhost:4351','http://localhost:8102');
  agent.connect(editor.editorId,editor.token,event=>sent.push(event));
  const accepted=await agent.submit(session.id,{type:'text.insert',target:{epoch:editor.epoch,path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'X'},'retry-lifecycle-key');
  await agent.result(editor.editorId,editor.token,{id:accepted.id,execution:'applied',targetVersion:1});
  await agent.result(editor.editorId,editor.token,{id:accepted.id,save:'failed',error:{code:'SAVE_FAILED',message:'Falha fictícia.'}});
  const job=agent.jobs.get(accepted.id);
  return {agent,session,editor,job,sent};
}

test('a disconnect during retry persistence returns an offline result without a timer or redispatch',async context=>{
  const {agent,editor,job,sent}=await saving(context);
  const persist=agent.persist.bind(agent);
  let first=true,disconnected;
  agent.persist=async value=>{
    await persist(value);
    if(first){first=false;disconnected=agent.disconnect(editor.editorId);await disconnected;}
  };
  const result=await agent.resumeSave(job.id);
  await disconnected;
  assert.equal(result.save,'failed');assert.equal(result.error.code,'EDITOR_OFFLINE');
  assert.equal(agent.timers.has(job.id),false);
  assert.deepEqual(sent.map(event=>event.kind),['command']);
});

test('a failing retry transport marks the save failed and clears its timer without repeating the edit',async context=>{
  const {agent,editor,job,sent}=await saving(context);
  agent.editor(editor.editorId).send=()=>{throw Error('Conexão encerrada.');};
  const result=await agent.resumeSave(job.id);
  assert.equal(result.save,'failed');assert.equal(result.error.code,'EDITOR_OFFLINE');
  assert.equal(agent.timers.has(job.id),false);
  assert.deepEqual(sent.map(event=>event.kind),['command']);
});

test('physical confirmation during retry persistence is preserved without a new save dispatch',async context=>{
  const {agent,session,job,sent}=await saving(context);
  const persist=agent.persist.bind(agent);let first=true;
  agent.persist=async value=>{await persist(value);if(first){first=false;session.committed=1;await agent.confirmCommitted(session.id);}};
  const result=await agent.resumeSave(job.id);
  assert.equal(result.save,'saved');assert.equal(agent.timers.has(job.id),false);
  assert.deepEqual(sent.map(event=>event.kind),['command']);
});


test('startup preserves unchanged journal files and durably reconciles interrupted commands', async context => {
  const { agent, session } = service(context);
  agent.root = await mkdtemp(join(tmpdir(), 'onlyoffice-agent-recovery-'));
  context.after(() => rm(agent.root, { recursive: true, force: true }));
  await agent.init();
  const intact = {
    id: '00000000-0000-0000-0000-000000000002', documentId: session.id, key: session.key,
    idempotencyKey: 'completed-command', argumentHash: 'a'.repeat(64), execution: 'applied',
    targetVersion: 1, save: 'saved'
  };
  const interrupted = {
    ...intact, id: '00000000-0000-0000-0000-000000000003', idempotencyKey: 'interrupted-command',
    execution: 'pending', save: 'pending'
  };
  await agent.persist(intact);
  await agent.persist(interrupted);
  const journal = job => join(agent.root, 'commands', job.id + '.json');
  const intactBefore = await stat(journal(intact));
  const restarted = new AgentService({ root: agent.root, store: agent.store });
  await restarted.init();
  assert.equal((await stat(journal(intact))).ino, intactBefore.ino);
  assert.equal(restarted.keys.get(session.id + ':' + intact.idempotencyKey), intact.id);
  const recovered = JSON.parse(await readFile(journal(interrupted), 'utf8'));
  assert.equal(recovered.execution, 'unknown');
  assert.equal(recovered.save, 'failed');
  assert.equal(recovered.error.code, 'INTERRUPTED');
  const recoveredBefore = await stat(journal(interrupted));
  await new AgentService({ root: agent.root, store: agent.store }).init();
  assert.equal((await stat(journal(interrupted))).ino, recoveredBefore.ino);
});
