import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,utimes} from 'node:fs/promises';import {readFileSync} from 'node:fs';import {join} from 'node:path';import {tmpdir} from 'node:os';
import {DesktopAgent} from '../desktop/agent-service.mjs';
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'oo-journal-')),path=join(root,'fixture.docx');await writeFile(path,'before');
 const agent=new DesktopAgent(join(root,'agent'));await agent.init();const connected=await agent.attach(path),editor=agent.editor(connected.editorId),sent=[];
 editor.send=packet=>sent.push(packet);t.after(async()=>{await agent.close();await rm(root,{recursive:true,force:true});});
 const request={type:'text.insert',target:{epoch:connected.epoch,path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'synthetic'};
 return {root,agent,connected,editor,sent,request,path:connected.path,journal:id=>join(agent.root,'commands',id+'.json')};
}
test('successful Desktop save uses four durable writes and retains exact evidence before sending',async t=>{
 const f=await fixture(t),snapshots=[],persist=f.agent.persist.bind(f.agent);let beforeSend;
 f.agent.persist=async job=>{await persist(job);snapshots.push(JSON.parse(await readFile(f.journal(job.id),'utf8')));};
 f.editor.send=packet=>{f.sent.push(packet);if(packet.kind==='save')beforeSend=JSON.parse(readFileSync(f.journal(packet.id),'utf8'));};
 const job=await f.agent.submit(f.connected.documentId,f.request,'journal-save-key');
 await f.agent.receipt(f.connected.editorId,{id:job.id,execution:'applied',result:{changed:true}});
 assert.equal(beforeSend.execution,'applied');assert.equal(beforeSend.save,'pending');assert.equal(beforeSend.editorId,f.editor.editorId);assert.equal(beforeSend.epoch,f.editor.epoch);
 assert.equal(beforeSend.desktopSave.before.hash,f.agent.jobs.get(job.id).desktopSave.before.hash);assert.ok(beforeSend.desktopSave.attempt);assert.ok(beforeSend.desktopSave.requestedAt);
 await writeFile(f.path,'after');const future=new Date(Date.now()+1000);await utimes(f.path,future,future);
 await f.agent.checkState(f.editor,{path:f.path,modified:false});assert.equal(f.agent.command(job.id).save,'saved');
 assert.equal(snapshots.length,4);assert.equal(f.sent.filter(packet=>packet.kind==='command').length,1);
});
test('failed pre-send evidence persistence sends nothing and explicit resume keeps idempotency',async t=>{
 const f=await fixture(t),persist=f.agent.persist.bind(f.agent);let injected=false;
 f.agent.persist=async job=>{if(job.desktopSave&&!injected){injected=true;throw Object.assign(Error('injected journal failure'),{code:'JOURNAL_FAILED'});}return persist(job);};
 const job=await f.agent.submit(f.connected.documentId,f.request,'journal-retry-key');await f.agent.receipt(f.connected.editorId,{id:job.id,execution:'applied'});
 assert.equal(f.sent.filter(packet=>packet.kind==='save').length,0);assert.equal(f.agent.command(job.id).save,'failed');
 await f.agent.resumeSave(job.id);assert.equal(f.sent.filter(packet=>packet.kind==='save').length,1);
 assert.equal((await f.agent.submit(f.connected.documentId,f.request,'journal-retry-key')).id,job.id);assert.equal(f.sent.filter(packet=>packet.kind==='command').length,1);
});
test('restart from the durable pre-send boundary retains execution and requires explicit save recovery',async t=>{
 const f=await fixture(t),persist=f.agent.persist.bind(f.agent);let release,ready;
 const gate=new Promise(resolve=>release=resolve),durable=new Promise(resolve=>ready=resolve);let paused=false;
 f.agent.persist=async job=>{await persist(job);if(job.desktopSave&&!paused){paused=true;ready();await gate;}};
 const job=await f.agent.submit(f.connected.documentId,f.request,'journal-crash-key');const receipt=f.agent.receipt(f.connected.editorId,{id:job.id,execution:'applied'});
 await durable;assert.equal(f.sent.filter(packet=>packet.kind==='save').length,0);
 const restarted=new DesktopAgent(f.agent.root);await restarted.init();t.after(()=>restarted.close());
 assert.equal(restarted.command(job.id).execution,'applied');assert.equal(restarted.command(job.id).save,'failed');assert.ok(restarted.jobs.get(job.id).desktopSave.before.hash);
 await f.agent.disconnect(f.connected.editorId);release();await receipt;
 assert.equal(f.sent.filter(packet=>packet.kind==='command').length,1);assert.equal(f.sent.filter(packet=>packet.kind==='save').length,0);
});
