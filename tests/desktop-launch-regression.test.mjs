import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { ensureDesktopBridge } from '../desktop/agent-launch.mjs';

test('process locks distinguish PID reuse and bound empty-owner startup without stealing live locks',async t=>{
 const root=await mkdtemp(join(tmpdir(),'desktop-lock-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const lock=join(root,'lock');await mkdir(lock);await writeFile(join(lock,'pid'),JSON.stringify({pid:process.pid,startedAt:'old process',token:'old'}));
 const {acquireProcessLock}=await import('../desktop/process-lock.mjs');
 const release=await acquireProcessLock(lock);await assert.rejects(acquireProcessLock(lock),/active/);await release();
 await mkdir(lock);await writeFile(join(lock,'pid'),'');
 await assert.rejects(acquireProcessLock(lock,{startingTimeout:30}),/starting/);assert.equal(await readFile(join(lock,'pid'),'utf8'),'');
 await rm(join(lock,'pid'));await assert.rejects(acquireProcessLock(lock,{startingTimeout:30}),/starting/);
});

test('detached bridge can write stderr after launcher readiness without EPIPE',async t=>{
 const root=await mkdtemp(join(tmpdir(),'desktop-stderr-'));t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(join(root,'agent'));await writeFile(join(root,'agent/desktop-secret.json'),JSON.stringify({secret:'a'.repeat(64)}));
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
 const config={data:root,port,origin:`http://127.0.0.1:${port}`,app:'/test.app',idle:2000};let child;
 t.after(async()=>{if(child&&child.exitCode===null){child.kill('SIGTERM');await new Promise(r=>child.once('exit',r));}});
 await ensureDesktopBridge(config,{spawnBridge:(exe,args,options)=>{
  child=spawn(exe,['--import','data:text/javascript,'+encodeURIComponent("setTimeout(()=>process.stderr.write('late stderr regression\\n'),500);"),...args],options);return child;
 }});
 await new Promise(r=>setTimeout(r,700));
 const {secret}=JSON.parse(await readFile(join(root,'agent/credentials.json')));
 assert.equal((await fetch(config.origin+'/health',{headers:{authorization:'Bearer '+secret}})).status,200);
 assert.match(await readFile(join(root,'agent/bridge.log'),'utf8'),/late stderr regression/);
});
