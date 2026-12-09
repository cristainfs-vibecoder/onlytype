import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installPaths, classifyApp } from '../desktop/installer.mjs';
import { inventory } from '../desktop/platform.mjs';
import { sha256 } from '../scripts/release-manifest.mjs';
for(const [apply,verify,restore]of [['apply','verify','restore'],['aplicar','verificar','restaurar']])test('installer accepts '+[apply,verify,restore,'status'].join(', '),async t=>{
 const {installerFixture}=await import('./fixtures/installer-race.mjs');
 const f=await installerFixture(t);
 assert.equal((await f.install({action:apply})).verified,true);
 assert.equal((await f.install({action:verify})).verified,true);
 assert.equal((await f.install({action:'status'})).state,'applied');
 assert.equal((await f.install({action:restore})).verified,true);
});
test('installer roots every payload and rollback path under DESTROOT',()=>{
 const p=installPaths('/tmp/fake');
 for(const value of Object.values(p))assert.ok(value.startsWith('/tmp/fake/'));
 assert.throws(()=>installPaths('relative'),/absolute/);
});
test('old app blocks before version checks; unknown official versions fail closed',()=>{
 assert.throws(()=>classifyApp({id:'local.onlyoffice.desktop'}),/migration/i);
 assert.equal(classifyApp(null),'missing');
 assert.equal(classifyApp({id:'asc.onlyoffice.ONLYOFFICE',version:'10.0.0',build:'564',team:'2WH24U26GJ'}),'official');
 assert.throws(()=>classifyApp({id:'asc.onlyoffice.ONLYOFFICE',version:'10.0.1',build:'564',team:'2WH24U26GJ'}),/pinned/);
 assert.throws(()=>classifyApp({id:'asc.onlyoffice.ONLYOFFICE',version:'10.0.0',build:'564',team:'OTHER'}),/pinned/);
});

import { mkdtemp, mkdir, writeFile, readFile, rm, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
test('installer retains committed journal through interrupted cleanup and clears orphan staging',async t=>{
 const root=await mkdtemp(join(await realpath(tmpdir()),'installer-cleanup-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const p=installPaths(root);await mkdir(p.data,{recursive:true});
 for(const path of [p.stage,p.previous,p.previousPayload])await mkdir(path);
 await writeFile(p.transaction,JSON.stringify({committed:true}));
 const {finishTransaction,restoreTransaction,clearStaleStage}=await import('../desktop/installer.mjs');
 let removed=0;await assert.rejects(finishTransaction(p,{remove:async(path,options)=>{if(++removed===2)throw Error('injected cleanup failure');await rm(path,options);}}),/injected cleanup failure/);
 assert.equal(JSON.parse(await readFile(p.transaction)).committed,true);
 await restoreTransaction(p);for(const path of [p.stage,p.previous,p.previousPayload,p.transaction])await assert.rejects(readFile(path),{code:'ENOENT'});
 await mkdir(p.stage);await writeFile(join(p.stage,'leftover'),'ours');await clearStaleStage(p);await mkdir(p.stage);
});

for (const action of ['aplicar','restaurar']) test('installer rechecks a late app launch before '+action+' swaps and rolls back its journal', async t => {
 const {installerFixture}=await import('./fixtures/installer-race.mjs');
 const f=await installerFixture(t),{p,state}=f;
 if(action==='restaurar')await f.install();
 else {
  await mkdir(p.payload,{recursive:true});await writeFile(join(p.payload,'keep'),'old payload');
  await mkdir(join(f.root,'usr/local/bin'),{recursive:true});await writeFile(p.command,'old command',{mode:0o755});
 }
 const {inventory}=await import('../desktop/platform.mjs');
 const beforeApp=await inventory(p.app),beforePayload=await inventory(p.payload),command=await readFile(p.command);
 const stateBefore=await readFile(p.state).catch(e=>{if(e.code!=='ENOENT')throw e;return null;});
 const checks=state.checks;let moved=false;
 await assert.rejects(f.install({action,checkpoint:async point=>{
  if(point==='before-swap')state.running=true;
  if(point==='after-move'){moved=true;throw Error('Swap reached with running app');}
 }}),/Quit ONLYOFFICE normally/);
 assert.equal(state.checks-checks,2,'initial check plus swap-time check');assert.equal(moved,false);
 assert.deepEqual(await inventory(p.app),beforeApp);assert.deepEqual(await inventory(p.payload),beforePayload);
 assert.deepEqual(await readFile(p.command),command);
 assert.deepEqual(await readFile(p.state).catch(e=>{if(e.code!=='ENOENT')throw e;return null;}),stateBefore);
 for(const path of [p.stage,p.transaction,p.previous,p.previousPayload,p.lock])await assert.rejects(readFile(path),{code:'ENOENT'});
 if(action==='aplicar')assert.equal(state.userActions.at(-1),'rollback');
 state.running=false;
 assert.equal((await f.install({action})).verified,true,'retry succeeds after the app closes');
});

async function changePayload(f){
 await writeFile(join(f.payload,'code-marker'),'v2');
 const hashes={...JSON.parse(await f.read(join(f.payload,'payload-hashes.json'))),'code-marker':await sha256(join(f.payload,'code-marker'))};
 await writeFile(join(f.payload,'payload-hashes.json'),JSON.stringify(hashes));return hashes;
}
test('aplicar replaces a different installed layer without restaurar',async t=>{
 const {installerFixture}=await import('./fixtures/installer-race.mjs');
 const f=await installerFixture(t),{p}=f;await f.install();const backup=await inventory(p.backup);
 const hashes=await changePayload(f);
 const result=await f.install();assert.equal(result.verified,true);assert.notEqual(result.idempotent,true);
 assert.equal(await f.read(join(p.payload,'code-marker')),'v2');assert.deepEqual(JSON.parse(await f.read(p.state)).sourcePayloadFiles,hashes);assert.deepEqual(await inventory(p.backup),backup);
 for(const path of [p.stage,p.transaction,p.previous,p.previousPayload,p.lock])await assert.rejects(readFile(path),{code:'ENOENT'});
 assert.equal((await f.install()).idempotent,true);
});

test('a failed layer replacement rolls back to the installed layer',async t=>{
 const {installerFixture}=await import('./fixtures/installer-race.mjs');
 const f=await installerFixture(t),{p}=f;await f.install();
 const app=await inventory(p.app),payload=await inventory(p.payload),backup=await inventory(p.backup),state=await readFile(p.state),command=await readFile(p.command);
 await changePayload(f);
 f.state.failFonts=true;await assert.rejects(f.install(),/Font generation failed/);
 assert.deepEqual(await inventory(p.app),app);assert.deepEqual(await inventory(p.payload),payload);assert.deepEqual(await inventory(p.backup),backup);assert.deepEqual(await readFile(p.state),state);assert.deepEqual(await readFile(p.command),command);
 for(const path of [p.stage,p.transaction,p.previous,p.previousPayload,p.lock])await assert.rejects(readFile(path),{code:'ENOENT'});
 f.state.failFonts=false;assert.equal((await f.install()).verified,true);assert.equal(await f.read(join(p.payload,'code-marker')),'v2');
});

test('a missing official backup refuses the replacement before any change',async t=>{
 const {installerFixture}=await import('./fixtures/installer-race.mjs');
 const f=await installerFixture(t),{p}=f;await f.install();const app=await inventory(p.app),payload=await inventory(p.payload),state=await readFile(p.state);
 await rm(p.backup,{recursive:true});await changePayload(f);
 await assert.rejects(f.install(),/official backup is missing/);
 assert.deepEqual(await inventory(p.app),app);assert.deepEqual(await inventory(p.payload),payload);assert.deepEqual(await readFile(p.state),state);await assert.rejects(readFile(p.transaction),{code:'ENOENT'});
});

for(const [name,bytes]of [['empty file',''],['empty list','{}'],['list as array','[]']])test('an invalid payload list ('+name+') is refused without changes',async t=>{
 const {installerFixture}=await import('./fixtures/installer-race.mjs');
 const f=await installerFixture(t),{p}=f;await f.install();const app=await inventory(p.app),payload=await inventory(p.payload),state=await readFile(p.state);
 await writeFile(join(f.payload,'payload-hashes.json'),bytes);
 await assert.rejects(f.install(),/payload-hashes|JSON/);
 assert.deepEqual(await inventory(p.app),app);assert.deepEqual(await inventory(p.payload),payload);assert.deepEqual(await readFile(p.state),state);await assert.rejects(readFile(p.transaction),{code:'ENOENT'});
});

test('a backup that fails the official pin reports the real reason',async t=>{
 const {installerFixture}=await import('./fixtures/installer-race.mjs');
 const f=await installerFixture(t),{p}=f;await f.install();await changePayload(f);
 f.state.backupTeam='OTHER';
 await assert.rejects(f.install(),/pinned official/);await assert.rejects(readFile(p.transaction),{code:'ENOENT'});
});

test('a tampered installed layer is still refused',async t=>{
 const {installerFixture}=await import('./fixtures/installer-race.mjs');
 const f=await installerFixture(t),{p}=f;await f.install();const payload=await inventory(p.payload),state=await readFile(p.state);
 await writeFile(join(p.app,'layer'),'tampered');
 await changePayload(f);
 await assert.rejects(f.install(),/Hash mismatch/);assert.deepEqual(await inventory(p.payload),payload);assert.deepEqual(await readFile(p.state),state);await assert.rejects(readFile(p.transaction),{code:'ENOENT'});
});
