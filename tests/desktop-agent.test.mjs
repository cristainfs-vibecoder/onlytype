import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizePlugin, savedEvidence, selectPath } from '../desktop/agent-logic.mjs';

test('plugin authentication requires exact loopback host, file origin and secret', () => {
  const headers={host:'127.0.0.1:47617',origin:'file://',authorization:'Bearer '+ 'a'.repeat(64)};
  const check=h=>authorizePlugin(h,47617,'a'.repeat(64));
  assert.doesNotThrow(()=>check(headers));
  for(const patch of [{host:'localhost:47617'},{host:'127.0.0.1:47618'},{origin:'null'},{origin:undefined},{origin:'https://evil.test'},{authorization:'Bearer wrong'}])assert.throws(()=>check({...headers,...patch}));
});
test('save requires changed disk evidence after request and an unmodified exact-path editor', () => {
  const before={mtimeNs:'100',size:10,hash:'a'}, after={mtimeNs:'300000000',size:11,hash:'b'};
  const input={before,after,requestedAt:200,path:'/tmp/a.docx',state:{path:'/tmp/a.docx',modified:false}};
  assert.equal(savedEvidence(input),true);
  for(const patch of [{after:before},{state:{path:'/tmp/b.docx',modified:false}},{state:{path:'/tmp/a.docx',modified:true}},{state:{path:'/tmp/a.docx'}},{requestedAt:400}])assert.equal(savedEvidence({...input,...patch}),false);
});
test('path routing rejects duplicate and stale connections, never matches by title', () => {
  const editors=[{path:'/one/same.docx',id:'a'},{path:'/two/same.docx',id:'b'}];
  assert.equal(selectPath(editors,'/two/same.docx').id,'b');
  assert.throws(()=>selectPath(editors,'same.docx'));
  assert.throws(()=>selectPath([...editors,editors[0]],'/one/same.docx'),{code:'AMBIGUOUS_EDITOR'});
  assert.throws(()=>selectPath([], '/one/same.docx'),{code:'EDITOR_OFFLINE'});
});

import { mkdtemp, mkdir, writeFile, readFile, rm, readdir, realpath, symlink, chmod, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DesktopAgent } from '../desktop/agent-service.mjs';

test('desktop session shares contract: exact routing, replay, disk save, retry and stale epoch',async t=>{
  const root=await mkdtemp(join(tmpdir(),'desktop-agent-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const a=join(root,'a.docx'),b=join(root,'b.docx');await writeFile(a,'before');await writeFile(b,'second');
  const agent=new DesktopAgent(join(root,'agent'));await agent.init();t.after(()=>agent.close());
  const first=await agent.attach(a),second=await agent.attach(b);
  assert.notEqual(first.documentId,second.documentId);
  const request={type:'text.insert',target:{epoch:first.epoch,path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'insert'};
  const job=await agent.submit(first.documentId,request,'desktop-test-key');
  assert.equal((await agent.submit(first.documentId,request,'desktop-test-key')).id,job.id);
  assert.equal(agent.editor(first.editorId).queue.length,1);assert.equal(agent.editor(second.editorId).queue.length,0);
  await agent.receipt(first.editorId,{id:job.id,execution:'applied',result:{changed:true}});
  assert.equal(agent.command(job.id).save,'pending');
  await agent.checkState(agent.editor(first.editorId),{path:a,modified:false});
  assert.equal(agent.command(job.id).save,'pending');
  await writeFile(a,'after the save request');
  await agent.checkState(agent.editor(first.editorId),{path:a,modified:true});
  assert.equal(agent.command(job.id).save,'pending');
  await agent.checkState(agent.editor(first.editorId),{path:a,modified:false});
  assert.equal(agent.command(job.id).save,'saved');
  assert.equal((await agent.resumeSave(job.id)).save,'saved');
  await assert.rejects(agent.receipt(first.editorId,{id:job.id,save:'saved'}),{code:'SAVE_UNCONFIRMED'});
  await agent.disconnect(first.editorId);
  await assert.rejects(agent.query(first.documentId,{type:'read'}),{code:'EDITOR_OFFLINE'});
  const reopened=await agent.attach(a);assert.equal(reopened.documentId,first.documentId);assert.notEqual(reopened.epoch,first.epoch);
  await assert.rejects(agent.submit(reopened.documentId,request,'desktop-new-key'),{code:'STALE_TARGET'});
  await assert.rejects(agent.submit(reopened.documentId,request,'desktop-test-key'),{code:'IDEMPOTENCY_CONFLICT'});
});

test('unknown execution survives restart and is never automatically dispatched',async t=>{
  const root=await mkdtemp(join(tmpdir(),'desktop-unknown-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const path=join(root,'a.docx');await writeFile(path,'fictitious');
  let agent=new DesktopAgent(join(root,'agent'));await agent.init();
  const e=await agent.attach(path);
  const job=await agent.submit(e.documentId,{type:'text.insert',target:{epoch:e.epoch,path:[0],fingerprint:'b'.repeat(64)},offset:0,text:'X'},'unknown-test-key');
  await agent.close();agent=new DesktopAgent(join(root,'agent'));await agent.init();t.after(()=>agent.close());
  assert.equal(agent.command(job.id).execution,'unknown');assert.equal(agent.editors.size,0);
});

import { nativeReceipt } from '../public/agent-receipt.mjs';
test('desktop native receipts retain the server-facing query shape and unknown/no-change rules',()=>{
  assert.deepEqual(nativeReceipt({id:'x',kind:'query'},{execution:'applied',changed:false,data:{blocks:[]}}),{id:'x',result:{blocks:[]}});
  assert.equal(nativeReceipt({id:'x',kind:'command'},null).execution,'unknown');
  assert.equal(nativeReceipt({id:'x',kind:'command'},{execution:'applied',changed:false}).execution,'rejected');
  assert.equal(nativeReceipt({id:'x',kind:'command'},{execution:'partial',changed:true,error:{code:'FAILED',message:'partial'}}).execution,'partial');
});

import { createDesktopBridge } from '../desktop/agent-bridge.mjs';
import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { BuilderService } from '../desktop/builder.mjs';
function mockFS(t,name,fn){t.mock.method(fs,name,fn);syncBuiltinESMExports();t.after(()=>{t.mock.restoreAll();syncBuiltinESMExports();});}
import { createServer } from 'node:net';
import { request as httpRequest } from 'node:http';
import { Readable } from 'node:stream';
import { EventEmitter } from 'node:events';
async function freePort(){const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const port=s.address().port;await new Promise(r=>s.close(r));return port;}
async function creationFixture(t,{builder=true,readPreference=async()=>'',openFile}={}){
 const root=await mkdtemp(join(await realpath(tmpdir()),'desktop-create-'));t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(join(root,'agent'));await writeFile(join(root,'agent/desktop-secret.json'),JSON.stringify({secret:'a'.repeat(64)}));
 const runtime=join(root,'runtime'),helper=join(root,'helper');await mkdir(runtime);await writeFile(join(runtime,'docbuilder'),'',{mode:0o700});await writeFile(helper,'');
 const config={data:root,port:47617,origin:'http://127.0.0.1:47617',app:join(root,'fixture.app'),idle:60000,...(builder?{builder:runtime,filesHelper:helper}:{})};
 const empty=join(config.app,'Contents/Resources/converter/empty');await mkdir(join(empty,'default'),{recursive:true});await writeFile(join(empty,'default/new.docx'),'native default');
 const bridge=await createDesktopBridge(config,{openFile:openFile ?? (path=>bridge.agent.attach(path)),readPreference});t.after(()=>bridge.close());
 const {secret}=JSON.parse(await readFile(join(root,'agent/credentials.json')));
 const create=value=>new Promise(resolve=>{
  const request=Readable.from([Buffer.from(JSON.stringify(value))]);Object.assign(request,{url:'/api/agent/v1/documents/create',method:'POST',headers:{host:'127.0.0.1:47617',authorization:'Bearer '+secret}});
  const response=new EventEmitter();response.setHeader=()=>{};response.writeHead=status=>{response.status=status;};response.end=bytes=>{response.emit('finish');resolve({status:response.status,...JSON.parse(bytes)});};
  bridge.server.emit('request',request,response);
 });
 return {root,empty,create,config};
}
test('create copies the native locale blank and falls back to default, then opens in the requested mode',async t=>{
 const f=await creationFixture(t,{readPreference:async(_domain,key)=>key==='CFBundleIdentifier'?'local.fixture':key==='asc_user_ui_lang'?'pt-BR':''}),locale='pt-BR';
 await mkdir(join(f.empty,locale),{recursive:true});await writeFile(join(f.empty,locale,'new.docx'),'native locale');
 const local=await f.create({path:join(f.root,'locale.DOCX'),mode:'editor'});
 assert.equal(local.status,200);assert.equal(local.created,true);assert.equal(local.mode,'editor');assert.ok(local.id);
 assert.equal(await readFile(local.path,'utf8'),'native locale');
 await rm(join(f.empty,locale),{recursive:true});
 const fallback=await f.create({path:join(f.root,'default.docx')});
 assert.equal(fallback.status,200);assert.equal(fallback.created,true);assert.equal(fallback.mode,'builder');assert.equal(await readFile(fallback.path,'utf8'),'native default');
});
test('create copies DOCX template bytes and canonicalizes the existing parent',async t=>{
 const f=await creationFixture(t),template=join(f.root,'template.DOCX'),alias=join(f.root,'alias');await writeFile(template,Buffer.from([0,1,2,255]));await symlink(f.root,alias);
 const result=await f.create({path:join(alias,'copy.docx'),template});
 assert.equal(result.status,200);assert.equal(result.path,join(f.root,'copy.docx'));assert.deepEqual(await readFile(result.path),await readFile(template));
});
test('create never overwrites existing files, dangling links or a competing creation and cleans staging files',async t=>{
 const f=await creationFixture(t),path=join(f.root,'existing.docx');await writeFile(path,'keep original');
 const existing=await f.create({path});assert.equal(existing.status,409);assert.equal(existing.error,'FILE_EXISTS');assert.equal(await readFile(path,'utf8'),'keep original');
 const dangling=join(f.root,'dangling.docx');await symlink(join(f.root,'missing.docx'),dangling);
 assert.equal((await f.create({path:dangling})).error,'FILE_EXISTS');
 const race=join(f.root,'race.docx'),results=await Promise.all([f.create({path:race}),f.create({path:race})]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.equal(results.find(r=>r.status===409).error,'FILE_EXISTS');
 assert.equal(await readFile(race,'utf8'),'native default');assert.equal((await readdir(f.root)).some(n=>n.startsWith('.onlyoffice-create-')),false);
});
test('create rejects invalid targets, templates, modes and unknown keys without creating files',async t=>{
 const f=await creationFixture(t),path=join(f.root,'new.docx'),directory=join(f.root,'directory.docx');await mkdir(directory);
 const cases=[
  [{path:'relative.docx'},'INVALID_PATH'],[{path:join(f.root,'new.dotx')},'INVALID_PATH'],[{path:join(f.root,'missing/new.docx')},'INVALID_PATH'],
  [{path,template:join(f.root,'bad.txt')},'INVALID_PATH'],[{path,template:'relative.docx'},'INVALID_PATH'],[{path,template:directory},'INVALID_PATH'],
  [{path,template:join(f.root,'absent.docx')},'INVALID_PATH'],[{path,overwrite:true},'INVALID_ARGUMENT'],[{path,mode:'invalid'},'INVALID_MODE'],
 ];
 for(const [value,error] of cases){const result=await f.create(value);assert.equal(result.status,400);assert.equal(result.error,error);}
 await assert.rejects(readFile(path),{code:'ENOENT'});assert.equal((await readdir(f.root)).some(n=>n.startsWith('.onlyoffice-create-')),false);
});
test('create from DOTX requires Builder and leaves no target or staging files when unavailable',async t=>{
 const f=await creationFixture(t,{builder:false}),template=join(f.root,'template.dotx'),path=join(f.root,'new.docx');await writeFile(template,'template');
 const result=await f.create({path,template,mode:'editor'});assert.equal(result.error,'BUILDER_UNAVAILABLE');
 await assert.rejects(readFile(path),{code:'ENOENT'});assert.equal((await readdir(f.root)).some(n=>n.startsWith('.onlyoffice-create-')),false);
});
test('create converts DOTX before publication and refuses a target appearing during conversion',async t=>{
 for(const race of [false,true])await t.test(race?'target appeared':'converted document',async t=>{
  const f=await creationFixture(t),template=join(f.root,'template.DOTX'),path=join(f.root,'created.docx');await writeFile(template,'template bytes');
  await writeFile(join(f.config.builder,'docbuilder'),`#!${process.execPath}
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
assert.equal(readdirSync(${JSON.stringify(f.root)}).some(n=>n.startsWith('.onlyoffice-create-')),false);
const script=readFileSync(process.argv.at(-1),'utf8'),output=JSON.parse(script.match(/builder.SaveFile\\("docx", (.+)\\);/)[1]);
${race?`writeFileSync(${JSON.stringify(path)},'competing file',{flag:'wx'});`:''}
writeFileSync(output,'converted document bytes');
`);await chmod(join(f.config.builder,'docbuilder'),0o700);
  const result=await f.create({path,template,mode:'editor'});
  assert.equal(result.status,race?409:200);if(race)assert.equal(result.error,'FILE_EXISTS');else{assert.equal(result.created,true);assert.equal(result.mode,'editor');}
  assert.equal(await readFile(path,'utf8'),race?'competing file':'converted document bytes');assert.equal(await readFile(template,'utf8'),'template bytes');
  assert.equal((await readdir(f.root)).some(n=>n.startsWith('.onlyoffice-create-')),false);assert.deepEqual(await readdir(join(f.root,'agent/builder')),[]);
 });
});
test('create uses editor UI language, AppleLocale and default in order, independent of Node locale',async t=>{
 for(const [ui,apple,folders,want] of [
  ['pt-BR','en_US',['pt-BR','en-US'],'pt-BR'],['','pt_BR',['pt-BR'],'pt-BR'],
  ['fr-FR','pt_BR',['pt-BR'],'pt-BR'],['','xx_YY',[],'default'],
 ])await t.test(`${ui || 'no UI'} / ${apple}`,async t=>{
  const calls=[],f=await creationFixture(t,{readPreference:async(domain,key)=>{
   calls.push([domain,key]);if(key==='CFBundleIdentifier')return 'local.fixture';
   if(key==='asc_user_ui_lang')return ui;return apple;
  }});
  for(const locale of folders){await mkdir(join(f.empty,locale));await writeFile(join(f.empty,locale,'new.docx'),locale);}
  const result=await f.create({path:join(f.root,'localized.docx'),mode:'editor'});
  assert.equal(result.status,200);assert.equal(await readFile(result.path,'utf8'),want==='default'?'native default':want);
  assert.deepEqual(calls.slice(0,2),[[join(f.config.app,'Contents/Info.plist'),'CFBundleIdentifier'],['local.fixture','asc_user_ui_lang']]);
  if(want!==ui)assert.ok(calls.some(([domain,key])=>domain==='-g'&&key==='AppleLocale'));
 });
 const f=await creationFixture(t,{readPreference:async()=>{throw Error('preference unavailable');}});
 const result=await f.create({path:join(f.root,'fallback.docx'),mode:'editor'});
 assert.equal(result.status,200);assert.equal(await readFile(result.path,'utf8'),'native default');
});
test('create checks Builder binary and helper before publishing in auto or builder mode',async t=>{
 for(const mode of ['auto','builder'])for(const missing of ['config','binary','executable','helper'])await t.test(`${mode} / ${missing}`,async t=>{
  const f=await creationFixture(t,{builder:missing!=='config'}),path=join(f.root,'new.docx');
  if(missing==='binary')await rm(join(f.config.builder,'docbuilder'));
  if(missing==='executable')await chmod(join(f.config.builder,'docbuilder'),0o600);
  if(missing==='helper')await rm(f.config.filesHelper);
  const result=await f.create({path,mode});assert.equal(result.error,'BUILDER_UNAVAILABLE');
  await assert.rejects(readFile(path),{code:'ENOENT'});
  assert.deepEqual(await readdir(join(f.root,'agent/builder')),[]);
 });
});
test('create reports a published file when editor launch, timeout or Builder open fails',async t=>{
 for(const kind of ['launch','timeout','builder','unavailable'])await t.test(kind,async t=>{
  const error=Object.assign(Error(kind+' failed'),{code:kind==='builder'?'BUILDER_FAILED':'OPEN_FAILED'});
  const f=await creationFixture(t,{openFile:async()=>{
   if(kind==='timeout')t.mock.timers.tick(45000);else throw error;
  }}),path=join(f.root,'published.docx');
  if(kind==='timeout')t.mock.timers.enable({apis:['setTimeout']});
  if(kind==='builder')t.mock.method(BuilderService.prototype,'open',async()=>{throw error;});
  if(kind==='unavailable'){
   const original=fs.link;mockFS(t,'link',async(...args)=>{await original(...args);await rm(join(f.config.builder,'docbuilder'));});
  }
  const result=await f.create({path,mode:['builder','unavailable'].includes(kind)?'builder':'editor'});
  assert.equal(result.status,200);assert.equal(result.created,true);assert.equal(result.opened,false);assert.equal(result.path,path);
  assert.equal(result.error.code,kind==='timeout'?'EDITOR_TIMEOUT':kind==='unavailable'?'BUILDER_UNAVAILABLE':error.code);
  assert.equal(typeof result.error.message,'string');assert.equal(await readFile(path,'utf8'),'native default');
  assert.deepEqual(await readdir(join(f.root,'agent/builder')),[]);
 });
});
test('create falls back to exclusive copy on unsupported links and still refuses competing files',async t=>{
 for(const code of ['ENOTSUP','EPERM','EXDEV'])for(const race of [false,true])await t.test(`${code} / ${race}`,async t=>{
  const f=await creationFixture(t),path=join(f.root,'copied.docx');
  mockFS(t,'link',async(_source,target)=>{if(race)await writeFile(target,'competitor');throw Object.assign(Error('no hard links'),{code});});
  const result=await f.create({path,mode:'editor'});
  assert.equal(result.status,race?409:200);if(race)assert.equal(result.error,'FILE_EXISTS');else assert.equal(result.created,true);
  assert.equal(await readFile(path,'utf8'),race?'competitor':'native default');
  assert.equal((await readdir(f.root)).some(n=>n.startsWith('.onlyoffice-create-')),false);
  assert.deepEqual(await readdir(join(f.root,'agent/builder')),[]);
 });
});
test('create makes a writable DOCX from a read-only template without changing the template',async t=>{
 const f=await creationFixture(t),template=join(f.root,'readonly.docx');await writeFile(template,'read-only bytes',{mode:0o444});
 const result=await f.create({path:join(f.root,'writable.docx'),template,mode:'editor'});
 assert.equal(result.status,200);assert.equal((await stat(result.path)).mode&0o777,0o644);
 assert.equal((await stat(template)).mode&0o777,0o444);assert.equal(await readFile(result.path,'utf8'),'read-only bytes');
});
test('create normalizes dot-dot before resolving a symlink parent like canonicalPath',async t=>{
 const f=await creationFixture(t),other=join(f.root,'other');await mkdir(join(other,'nested'),{recursive:true});await symlink(join(other,'nested'),join(f.root,'alias'));
 const result=await f.create({path:f.root+'/alias/../normalized.docx',mode:'editor'});
 assert.equal(result.status,200);assert.equal(result.path,join(f.root,'normalized.docx'));
 await assert.rejects(readFile(join(other,'normalized.docx')),{code:'ENOENT'});
});
test('create maps private temp, staging and template permission errors to PERMISSION_DENIED',async t=>{
 for(const code of ['EACCES','EPERM','EROFS'])for(const point of ['private','staging','template'])await t.test(`${point} / ${code}`,async t=>{
  const f=await creationFixture(t),template=join(f.root,'template.docx'),path=join(f.root,'denied.docx');await writeFile(template,'template');
  const method=point==='template'?'copyFile':'mkdtemp',original=fs[method];
  mockFS(t,method,async(...args)=>{
   const target=args[0];if(point==='template'?target===template:point==='private'?target.startsWith(join(f.root,'agent/builder')):target.startsWith(join(f.root,'.onlyoffice-create-')))
    throw Object.assign(Error('permission denied'),{code});
   return original(...args);
  });
  const result=await f.create({path,template,mode:'editor'});assert.equal(result.status,403);assert.equal(result.error,'PERMISSION_DENIED');
  await assert.rejects(readFile(path),{code:'ENOENT'});assert.deepEqual(await readdir(join(f.root,'agent/builder')),[]);
  assert.equal((await readdir(f.root)).some(n=>n.startsWith('.onlyoffice-create-')),false);
 });
});
test('HTTP boundary rejects wrong origin/secret/host and oversized bodies; idle closes the bridge',async t=>{
  const root=await mkdtemp(join(tmpdir(),'desktop-http-'));t.after(()=>rm(root,{recursive:true,force:true}));
  await mkdir(join(root,'agent'));const secret='c'.repeat(64);await writeFile(join(root,'agent/desktop-secret.json'),JSON.stringify({secret}));
  const port=await freePort(),origin=`http://127.0.0.1:${port}`;
  const bridge=await createDesktopBridge({data:root,port,origin,app:'/test.app',idle:1000});await bridge.listen();t.after(()=>bridge.close());
  const headers={origin:'file://',authorization:'Bearer '+secret,'content-type':'application/json'};
  const request=(patch={},body='{}')=>fetch(origin+'/desktop/connect',{method:'POST',headers:{...headers,...patch},body});
  assert.equal((await request({origin:'null'})).status,403);
  assert.equal((await request({authorization:'Bearer wrong'})).status,401);
  const hostStatus=await new Promise((resolve,reject)=>{const r=httpRequest(origin+'/desktop/connect',{method:'POST',headers:{...headers,host:'localhost:'+port}},res=>{res.resume();resolve(res.statusCode);});r.on('error',reject);r.end('{}');});
  assert.equal(hostStatus,403);
  assert.equal((await request({},'x'.repeat(120000))).status,413);
  const response=await fetch(origin+'/desktop/connect',{method:'OPTIONS',headers:{origin:'file://','access-control-request-method':'POST','access-control-request-headers':'authorization,content-type'}});
  assert.equal(response.status,204);assert.equal(response.headers.get('access-control-allow-origin'),'file://');
  await new Promise(resolve=>bridge.server.once('close',resolve));assert.equal(bridge.server.listening,false);
});
test('reconnection in the same editor lifetime does not clear unknown execution',async t=>{
  const root=await mkdtemp(join(tmpdir(),'desktop-reconnect-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const path=join(root,'a.docx');await writeFile(path,'document');
  const agent=new DesktopAgent(join(root,'agent'));await agent.init();t.after(()=>agent.close());
  const lifetime='11111111-1111-1111-1111-111111111111';let e=await agent.attach(path,lifetime);
  const request={type:'text.insert',target:{epoch:e.epoch,path:[0],fingerprint:'b'.repeat(64)},offset:0,text:'X'};
  await agent.submit(e.documentId,request,'lost-receipt-key');await agent.disconnect(e.editorId);
  e=await agent.attach(path,lifetime);
  await assert.rejects(agent.submit(e.documentId,{...request,target:{...request.target,epoch:e.epoch}},'different-request-key'),{code:'EXECUTION_UNKNOWN'});
});

import { applyFiles, restoreFiles, verifyFiles } from '../desktop/files.mjs';
test('agent layer upgrades only known bytes and restores added files',async t=>{
  const root=await mkdtemp(join(tmpdir(),'desktop-layer-update-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const app=join(root,'app'),backup=join(root,'backup');await mkdir(app);
  await applyFiles(app,backup,{'plugin.js':null},{'plugin.js':Buffer.from('version 1')});
  await applyFiles(app,backup,{'plugin.js':null},{'plugin.js':Buffer.from('version 2')},{upgrade:true});await verifyFiles(app,backup);
  await writeFile(join(app,'plugin.js'),'unknown edits');
  await assert.rejects(applyFiles(app,backup,{'plugin.js':null},{'plugin.js':Buffer.from('version 3')},{upgrade:true}),/Unknown file/);
  await writeFile(join(app,'plugin.js'),'version 2');await restoreFiles(app,backup);
  await assert.rejects(readFile(join(app,'plugin.js')),{code:'ENOENT'});
});

test('retry_save dispatches only a save and never repeats the native edit',async t=>{
  const root=await mkdtemp(join(tmpdir(),'desktop-retry-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const path=join(root,'a.docx');await writeFile(path,'before');
  const agent=new DesktopAgent(join(root,'agent'));await agent.init();t.after(()=>agent.close());
  const e=await agent.attach(path),editor=agent.editor(e.editorId);
  const job=await agent.submit(e.documentId,{type:'text.insert',target:{epoch:e.epoch,path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'X'},'retry-save-key');
  await agent.receipt(e.editorId,{id:job.id,execution:'applied',result:{changed:true}});
  await agent.expire(agent.jobs.get(job.id),'SAVE_TIMEOUT');assert.equal(agent.command(job.id).save,'failed');
  const before=agent.jobs.get(job.id).desktopSave.attempt;
  await agent.resumeSave(job.id);assert.notEqual(agent.jobs.get(job.id).desktopSave.attempt,before);
  assert.equal(editor.queue.filter(x=>x.kind==='command').length,1);assert.equal(editor.queue.filter(x=>x.kind==='save').length,2);
  await writeFile(path,'saved on retry');await agent.checkState(editor,{path,modified:false});assert.equal(agent.command(job.id).save,'saved');
});

import { ensureDesktopBridge } from '../desktop/agent-launch.mjs';
import { watch } from 'node:fs';
test('simultaneous MCP startup launches one detached bridge; idle exit removes its lock',async t=>{
  const root=await mkdtemp(join(tmpdir(),'desktop-startup-'));t.after(()=>rm(root,{recursive:true,force:true}));
  await mkdir(join(root,'agent'));await writeFile(join(root,'agent/desktop-secret.json'),JSON.stringify({secret:'d'.repeat(64)}));
  const port=await freePort(),config={data:root,port,origin:`http://127.0.0.1:${port}`,app:'/test.app',idle:1000};
  await Promise.all([ensureDesktopBridge(config),ensureDesktopBridge(config)]);
  const pid=JSON.parse(await readFile(join(root,'agent/bridge.lock/pid'),'utf8')).pid;assert.ok(pid>1);
  const {secret}=JSON.parse(await readFile(join(root,'agent/credentials.json'),'utf8'));
  assert.equal((await fetch(config.origin+'/health',{headers:{authorization:'Bearer '+secret}})).status,200);
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{watcher.close();reject(Error('Idle lock was not removed'));},5000);
    const watcher=watch(join(root,'agent'),async()=>{try{await readFile(join(root,'agent/bridge.lock/pid'));}catch(e){if(e.code==='ENOENT'){clearTimeout(timer);watcher.close();resolve();}}});
  });
  await assert.rejects(fetch(config.origin+'/health'));
});

test('opening a connected desktop path selects it without launching another editor',async t=>{
 const root=await mkdtemp(join(tmpdir(),'desktop-select-'));t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(join(root,'agent'));await writeFile(join(root,'agent/desktop-secret.json'),JSON.stringify({secret:'e'.repeat(64)}));
 const path=join(root,'document.docx');await writeFile(path,'fixture');
 const port=await freePort(),origin=`http://127.0.0.1:${port}`;let opened=0;
 const bridge=await createDesktopBridge({data:root,port,origin,app:'/test.app',idle:5000},{openFile:async()=>{opened++;}});
 await bridge.listen();t.after(()=>bridge.close());await bridge.agent.attach(path);
 const {secret}=JSON.parse(await readFile(join(root,'agent/credentials.json')));
 const response=await fetch(origin+'/api/agent/v1/documents/open',{method:'POST',headers:{authorization:'Bearer '+secret,'content-type':'application/json'},body:JSON.stringify({path,mode:'auto'})});
 assert.equal(response.status,200);assert.equal((await response.json()).mode,'editor');assert.equal(opened,0);
});

test('retry_save rebinds a reconnected editor of the same lifetime and requires disk evidence',async t=>{
 const root=await mkdtemp(join(tmpdir(),'desktop-save-reconnect-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const path=join(root,'a.docx');await writeFile(path,'before');
 const agent=new DesktopAgent(join(root,'agent'));await agent.init();t.after(()=>agent.close());
 const lifetime='22222222-2222-2222-2222-222222222222',e=await agent.attach(path,lifetime);
 const job=await agent.submit(e.documentId,{type:'text.insert',target:{epoch:e.epoch,path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'X'},'reconnect-save-key');
 await agent.receipt(e.editorId,{id:job.id,execution:'applied',result:{changed:true}});await agent.disconnect(e.editorId);
 const next=await agent.attach(path,lifetime),editor=agent.editor(next.editorId);
 await agent.resumeSave(job.id);
 assert.deepEqual(editor.queue.map(p=>p.kind),['save']);assert.equal(agent.jobs.get(job.id).epoch,next.epoch);
 await agent.checkState(editor,{path,modified:false});assert.equal(agent.command(job.id).save,'pending');
 await writeFile(path,'saved after reconnect');await agent.checkState(editor,{path,modified:false});assert.equal(agent.command(job.id).save,'saved');
 await agent.disconnect(next.editorId);await agent.attach(path,'33333333-3333-3333-3333-333333333333');
 const pending=agent.jobs.get(job.id);pending.save='failed';await assert.rejects(agent.resumeSave(job.id),{code:'STALE_EXECUTOR'});
});

test('bridge idle lifetime counts authenticated API activity and open Builder documents',async t=>{
 const root=await mkdtemp(join(tmpdir(),'desktop-builder-idle-'));t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(join(root,'agent'));await writeFile(join(root,'agent/desktop-secret.json'),JSON.stringify({secret:'f'.repeat(64)}));
 const runtime=join(root,'runtime');await mkdir(runtime);await writeFile(join(runtime,'docbuilder'),'',{mode:0o700});await writeFile(join(root,'helper'),'');const path=join(root,'a.docx');await writeFile(path,'fixture');
 const port=await freePort(),origin=`http://127.0.0.1:${port}`;
 const bridge=await createDesktopBridge({data:root,port,origin,app:'/test.app',idle:1000,builder:runtime,filesHelper:join(root,'helper')});await bridge.listen();t.after(()=>bridge.close());
 const {secret}=JSON.parse(await readFile(join(root,'agent/credentials.json'))),headers={authorization:'Bearer '+secret,'content-type':'application/json'};
 const api=(route,value)=>new Promise((resolve,reject)=>{
  const req=httpRequest(origin+route,{method:value?'POST':'GET',headers,agent:false},res=>{let body='';res.on('data',b=>body+=b);res.on('end',()=>resolve({status:res.statusCode,value:JSON.parse(body)}));});req.on('error',reject);req.end(value?JSON.stringify(value):undefined);
 });
 await new Promise(r=>setTimeout(r,600));assert.equal((await api('/api/agent/v1/documents')).status,200);await new Promise(r=>setTimeout(r,600));
 assert.equal(bridge.server.listening,true);
 const response=await api('/api/agent/v1/documents/open',{path,mode:'builder'});assert.equal(response.status,200);const doc=response.value;
 await new Promise(r=>setTimeout(r,1200));assert.equal(bridge.server.listening,true);
 assert.equal((await api(`/api/agent/v1/documents/${doc.id}/capabilities`)).status,200);
});
