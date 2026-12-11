import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseMode, builderEpoch } from '../desktop/builder.mjs';
test('builder mode refuses a connected file and auto prefers editor',()=>{
 const editors=[{path:'/a.docx'}];
 assert.equal(chooseMode('/a.docx','auto',editors),'editor');
 assert.equal(chooseMode('/b.docx','auto',editors),'builder');
 assert.throws(()=>chooseMode('/a.docx','builder',editors),/open/);
 assert.throws(()=>chooseMode('/a.docx','invalid',editors),/mode/);
});
test('builder references change on content or file identity changes',()=>{
 const value=builderEpoch({hash:'a',identity:'1'});
 assert.equal(value,builderEpoch({hash:'a',identity:'1'}));
 assert.notEqual(value,builderEpoch({hash:'b',identity:'1'}));
 assert.notEqual(value,builderEpoch({hash:'a',identity:'2'}));
});

import { mkdtemp, mkdir, writeFile, readFile, rm, stat, readdir, realpath, chmod } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { BuilderService } from '../desktop/builder.mjs';
import { EventEmitter } from 'node:events';
import { digest } from '../desktop/files.mjs';
async function fixture(t){
 const root=await mkdtemp(join(await realpath(tmpdir()),'builder-regression-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const path=join(root,'document.docx');await writeFile(path,'before');const builder=join(root,'runtime');await mkdir(builder);await writeFile(join(builder,'docbuilder'),'',{mode:0o700});const helper=join(root,'helper');await writeFile(helper,'');
 const config={data:join(root,'data'),builder,filesHelper:helper};return {root,path,config,agent:{editors:new Map()}};
}
async function snapshot(path){const s=await stat(path,{bigint:true});return {hash:digest(await readFile(path)),identity:`${s.dev}:${s.ino}`,size:Number(s.size),mtimeNs:String(s.mtimeNs)};}
test('DOTX conversion needs no filesHelper, uses runtime flags and cleans up on success or invalid output',async t=>{
 const f=await fixture(t),service=new BuilderService(f.config,f.agent);await service.init();
 const template=join(f.root,'template.dotx'),output=join(f.root,'created.docx');await writeFile(template,'DOTX input');
 await writeFile(join(f.config.builder,'docbuilder'),`#!${process.execPath}
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const args=process.argv.slice(2);
assert.deepEqual(args.slice(0,3),['--work-directory='+${JSON.stringify(f.config.builder)},'--fonts-system=false','--fonts-dir='+${JSON.stringify(join(f.config.builder,'fonts'))}]);
const script=readFileSync(args[3],'utf8'),input=JSON.parse(script.match(/builder.OpenFile\\((.+)\\);/)[1]),output=JSON.parse(script.match(/builder.SaveFile\\("docx", (.+)\\);/)[1]);
assert.ok(script.includes('builder.CloseFile();'));
assert.equal(readFileSync(input,'utf8'),'DOTX input');writeFileSync(output,'converted DOCX');
`,{mode:0o700});
 // The fixture created the executable before writeFile, so set its executable bit explicitly.
 await chmod(join(f.config.builder,'docbuilder'),0o700);
 delete f.config.filesHelper;
 await service.convertTemplate(template,output);assert.equal(await readFile(output,'utf8'),'converted DOCX');assert.deepEqual(await readdir(service.root),[]);
 await rm(output);
 for(const script of [`#!${process.execPath}\nprocess.exit(1);\n`,`#!${process.execPath}\n`, `#!${process.execPath}\nimport {readFileSync,writeFileSync} from 'node:fs';const script=readFileSync(process.argv.at(-1),'utf8');writeFileSync(JSON.parse(script.match(/builder.SaveFile\\("docx", (.+)\\);/)[1]),'');\n`]){
  await writeFile(join(f.config.builder,'docbuilder'),script);
  await assert.rejects(service.convertTemplate(template,output),{code:'BUILDER_FAILED'});
  await assert.rejects(readFile(output),{code:'ENOENT'});assert.deepEqual(await readdir(service.root),[]);
 }
 await rm(join(f.config.builder,'docbuilder'));await assert.rejects(service.convertTemplate(template,output),{code:'BUILDER_UNAVAILABLE'});
});
test('interrupted Builder writes resolve pre-write or expected bytes and otherwise require fresh open',async t=>{
 const f=await fixture(t),first=new BuilderService(f.config,f.agent);await first.init();const doc=await first.open(f.path);
 const before=await snapshot(f.path),job={id:'interrupted',path:f.path,documentId:doc.id,execution:'applied',save:'pending',before,expected:{hash:digest('after'),size:5}};await first.persist(job);
 const service=new BuilderService(f.config,f.agent);await service.init();await service.command(job.id);assert.equal(service.jobs.get(job.id).execution,'rejected');assert.equal(service.jobs.get(job.id).save,'failed');
 await first.persist(job);await writeFile(f.path,'after');const saved=new BuilderService(f.config,f.agent);await saved.init();await saved.command(job.id);assert.equal(saved.jobs.get(job.id).execution,'applied');assert.equal(saved.jobs.get(job.id).save,'saved');
 await first.persist(job);await writeFile(f.path,'before');const touched=new BuilderService(f.config,f.agent);await touched.init();await touched.command(job.id);assert.equal(touched.jobs.get(job.id).execution,'unknown');
 await first.persist(job);await writeFile(f.path,'external edit');const unknown=new BuilderService(f.config,f.agent);await unknown.init();await unknown.command(job.id);assert.equal(unknown.jobs.get(job.id).execution,'unknown');
 // A handle opened before a later interruption may not authorize a new write.
 const old=await unknown.open(f.path);old.recoverySnapshot=undefined;
 const request={type:'text.insert',target:{epoch:'e',path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'X'};
 await assert.rejects(unknown.submit(old.id,request,'blocked-old-handle'),{code:'EXECUTION_UNKNOWN'});
 const fresh=await unknown.open(f.path);let writes=0;
 unknown.write=async(_id,_request,job)=>{const bytes='fresh write '+(++writes);await writeFile(f.path,bytes);job.expected={hash:digest(bytes),size:bytes.length};return {execution:'applied',save:'saved'};};
 assert.equal((await unknown.submit(fresh.id,request,'fresh-open-allows')).save,'saved');
 assert.equal((await unknown.submit(fresh.id,request,'fresh-second-write')).save,'saved');
 await writeFile(f.path,'another external edit');await assert.rejects(unknown.submit(fresh.id,request,'changed-again-key'),{code:'EXECUTION_UNKNOWN'});
});

test('read-only Builder snapshots use private bridge data and leave the document directory untouched',async t=>{
 const f=await fixture(t),service=new BuilderService(f.config,f.agent);await service.init();const doc=await service.open(f.path);const entries=await readdir(f.root);let inputPath;
 service.helper=async(operation,path,input)=>{assert.equal(operation,'snapshot');inputPath=input;await writeFile(input,await readFile(path));return snapshot(path);};
 service.invoke=async()=>({execution:'applied',data:{blocks:[]}});
 assert.deepEqual(await service.query(doc.id,{type:'read'}),{mode:'builder',blocks:[]});
 assert.ok(inputPath.startsWith(join(f.config.data,'agent/builder')+'/'));assert.equal((await stat(join(f.config.data,'agent/builder'))).mode&0o077,0);
 assert.deepEqual(await readdir(f.root),entries);
});

test('only structural Builder queries skip explicit layout calculation',async t=>{
 const f=await fixture(t),service=new BuilderService(f.config,f.agent);await service.init();const doc=await service.open(f.path);
 const target={epoch:'e',path:[0],fingerprint:'a'.repeat(64)}, calls=[];
 service.helper=async(operation,path,input)=>{assert.equal(operation,'snapshot');await writeFile(input,await readFile(path));return snapshot(path);};
 service.invoke=async(_input,output,request,_epoch,_dir,options)=>{
  assert.equal(output,null);calls.push([request.type,options?.recalculate]);return {execution:'applied',data:{}};
 };
 for(const request of [{type:'styles'},{type:'comments'},{type:'read'},{type:'search',text:'a'},{type:'notes',kind:'footnote'},{type:'table',target}])
  await service.query(doc.id,request);
 assert.deepEqual(calls,[['styles',false],['comments',false],['read',true],['search',true],['notes',true],['table',true]]);
});

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
test('Builder records write evidence before replace and resolves injected lost acknowledgements',async t=>{
 for(const point of ['before','after','external'])await t.test(point,async t=>{
  const f=await fixture(t),service=new BuilderService(f.config,f.agent);await service.init();const doc=await service.open(f.path);
  const parts=join(f.root,'parts');await mkdir(join(parts,'word'),{recursive:true});await writeFile(join(parts,'[Content_Types].xml'),'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>');await writeFile(join(parts,'word/document.xml'),'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body/></w:document>');
  const output=join(f.root,'expected.docx');await promisify(execFile)('/usr/bin/zip',['-q',output,'[Content_Types].xml','word/document.xml'],{cwd:parts});
  service.invoke=async(_input,outputPath)=>{if(outputPath)await writeFile(outputPath,await readFile(output));return {execution:'applied',data:{changed:true}};};
  service.helper=async(operation,path,input)=>{
   if(operation==='snapshot'){await writeFile(input,await readFile(path));return snapshot(path);}
   assert.equal(operation,'replace');const job=[...service.jobs.values()][0],recorded=JSON.parse(await readFile(join(service.root,job.id+'.json')));
   assert.equal(recorded.save,'pending');assert.deepEqual(recorded.before,await snapshot(path));assert.equal(recorded.expected.hash,digest(await readFile(input)));
   if(point==='after')await writeFile(path,await readFile(input));if(point==='external')await writeFile(path,'external change');throw Error('injected lost helper acknowledgement');
  };
  const job=await service.submit(doc.id,{type:'text.insert',target:{epoch:'e',path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'X'},'injected-builder-write');
  assert.equal(job.execution,{before:'rejected',after:'applied',external:'unknown'}[point]);assert.equal(job.save,point==='after'?'saved':'failed');
 });
});

test('idle Builder handles expire while active use and in-flight operations retain them, without losing durable idempotency',async t=>{
  const f=await fixture(t);let activities=0;f.agent.events=new EventEmitter();f.agent.events.on('activity',()=>activities++);
  const service=new BuilderService(f.config,f.agent);await service.init();t.after(()=>service.close?.());
  t.mock.timers.enable({apis:['setTimeout']});
  const doc=await service.open(f.path),request={type:'text.insert',target:{epoch:'e',path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'X'};
  const job={id:'idle-command',documentId:doc.id,path:doc.path,idempotencyKey:'idle-command-key',argumentHash:digest(JSON.stringify(request)),execution:'applied',save:'saved'};
  service.jobs.set(job.id,job);await service.persist(job);
  t.mock.timers.tick(1799999);service.capabilities(doc.id);t.mock.timers.tick(1799999);assert.equal(service.documents.has(doc.id),true);
  service.busy.add(doc.path);t.mock.timers.tick(2);assert.equal(service.documents.has(doc.id),true);
  service.busy.delete(doc.path);t.mock.timers.tick(1800001);assert.equal(service.documents.has(doc.id),false);
  assert.throws(()=>service.get(doc.id),error=>error.code==='HANDLE_EXPIRED'&&/closed after inactivity.*open it again/.test(error.message));
  assert.throws(()=>service.get('never-existed'),{code:'NOT_FOUND'});assert.equal(service.has(doc.id),true);assert.equal(service.has('never-existed'),false);assert.equal((await service.command(job.id)).save,'saved');
  const next=await service.open(f.path);assert.notEqual(next.id,doc.id);service.write=()=>assert.fail('must not replay a durable edit');
  assert.equal((await service.submit(next.id,request,'idle-command-key')).id,job.id);
  assert.equal(activities,1);service.close();assert.equal(service.leases.size,0);assert.equal(service.documents.size,0);
});
