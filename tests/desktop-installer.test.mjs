import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installPaths, classifyApp } from '../desktop/installer.mjs';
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
