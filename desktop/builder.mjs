import { readFile, writeFile, mkdir, mkdtemp, rm, stat, readdir, access, copyFile, constants } from 'node:fs/promises';
import { join, dirname, basename, extname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { nativeBundle } from '../extensions/agent-editor/build.mjs';
import { failure, validateDocument, atomicWrite, nativeWithHelper } from '../server/files.mjs';
import { operations, validateRequest, MAX_RESPONSE, nativeEntry, EDITOR_ONLY } from '../shared/agent-contract.mjs';
import { canonicalPath, diskEvidence, fileStamp, sameStamp } from './agent-service.mjs';
import { digest } from './files.mjs';
const run=promisify(execFile);
export function chooseMode(path,mode='auto',editors=[]) {
 if(!['auto','editor','builder'].includes(mode))throw failure('INVALID_MODE','Invalid document mode.');
 const connected=editors.some(e=>e.path===path);
 if(mode==='builder'&&connected)throw failure('FILE_OPEN','This file is open in the editor.',409);
 return mode==='auto'?(connected?'editor':'builder'):mode;
}
export const builderEpoch=({hash,identity})=>digest(JSON.stringify([hash,identity]));
export class BuilderService {
 constructor(config,agent){this.config=config;this.agent=agent;this.documents=new Map();this.expired=new Set();this.leases=new Map();this.jobs=new Map();this.busy=new Set();}
 async init(){
  this.root=join(this.config.data,'agent/builder');await mkdir(this.root,{recursive:true,mode:0o700});
  for(const name of await readdir(this.root))if(name.endsWith('.json')){
   const job=JSON.parse(await readFile(join(this.root,name),'utf8'));
   if(job.execution==='pending'||job.save==='pending'){job.execution='unknown';job.save='failed';job.error={code:'INTERRUPTED',message:'Inspect recovery before issuing a new edit.'};}
   this.jobs.set(job.id,job);
  }
 }
 async open(path){
  path=await canonicalPath(path);if(extname(path).toLowerCase()!=='.docx')throw failure('FORMAT','Builder mode supports DOCX only.');
  await this.assertClosed(path);
  if(!this.config.builder||!this.config.filesHelper)throw failure('BUILDER_UNAVAILABLE','Configure ONLYOFFICE_BUILDER and ONLYOFFICE_FILES_HELPER.');
  await stat(join(this.config.builder,'docbuilder'));await stat(this.config.filesHelper);
  const id=randomUUID(),doc={id,path,title:basename(path),mode:'builder',ready:true,editors:[]};
  await this.reconcilePath(path);
  if([...this.jobs.values()].some(j=>j.path===path&&j.execution==='unknown'))doc.recoverySnapshot=JSON.stringify(await diskEvidence(path));
  this.documents.set(id,doc);this.touch(doc);return doc;
 }
 async assertClosed(path){
  const target=await stat(path);
  for(const e of this.agent.editors.values()){
   const other=await stat(e.path).catch(()=>null);
   if(e.path===path||other&&other.dev===target.dev&&other.ino===target.ino)throw failure('FILE_OPEN','This file is open in the editor.',409);
  }
 }
 capabilities(id){this.get(id);return {documentId:id,mode:'builder',editors:[],operations:Object.fromEntries(Object.entries(operations).filter(([name])=>!EDITOR_ONLY.includes(name)))};}
 touch(doc){
  clearTimeout(this.leases.get(doc.id));
  const timer=setTimeout(()=>{
   if(this.busy.has(doc.path)){this.touch(doc);return;}
   this.leases.delete(doc.id);this.documents.delete(doc.id);this.expired.add(doc.id);
   if(this.expired.size>256)this.expired.delete(this.expired.values().next().value);
   this.agent.events?.emit('activity');
  },30*60*1000);
  timer.unref?.();this.leases.set(doc.id,timer);
 }
 close(){for(const timer of this.leases.values())clearTimeout(timer);this.leases.clear();this.documents.clear();this.expired.clear();}
 has(id){return this.documents.has(id)||this.expired.has(id);}
 get(id){const doc=this.documents.get(id);if(!doc){if(this.expired.has(id))throw failure('HANDLE_EXPIRED','Document closed after inactivity; open it again.',410);throw failure('NOT_FOUND','Builder document not found.',404);}this.touch(doc);return doc;}
 async helper(...args){return nativeWithHelper(this.config.filesHelper,args);}
 async convertTemplate(input,output){
  if(!this.config.builder||!this.config.filesHelper)throw failure('BUILDER_UNAVAILABLE','Configure ONLYOFFICE_BUILDER and ONLYOFFICE_FILES_HELPER.');
  const binary=join(this.config.builder,'docbuilder');
  try{await access(binary,constants.X_OK);await stat(this.config.filesHelper);}
  catch{throw failure('BUILDER_UNAVAILABLE','Builder runtime is unavailable.');}
  const dir=await mkdtemp(join(this.root,'.onlyoffice-builder-'));
  try{
   const script=join(dir,'create.docbuilder'),converted=join(dir,'output.docx');
   await writeFile(script,`builder.SetTmpFolder(${JSON.stringify(dir)});\nbuilder.OpenFile(${JSON.stringify(input)});\nbuilder.SaveFile("docx", ${JSON.stringify(converted)});\nbuilder.CloseFile();\n`,{mode:0o600});
   await run(binary,['--work-directory='+this.config.builder,'--fonts-system=false','--fonts-dir='+join(this.config.builder,'fonts'),script],{timeout:70000,maxBuffer:MAX_RESPONSE*2,cwd:dir});
   const result=await stat(converted);if(!result.isFile()||!result.size)throw Error('Builder did not produce a non-empty DOCX.');
   await copyFile(converted,output,constants.COPYFILE_EXCL);
  }catch(error){throw failure(['ENOENT','EACCES','ENOEXEC'].includes(error.code)&&error.path===binary?'BUILDER_UNAVAILABLE':'BUILDER_FAILED',error.message);}
  finally{await rm(dir,{recursive:true,force:true});}
 }
 async invoke(input,output,request,epoch,dir,{recalculate=true}={}){
  const packet={request,epoch,deadline:Date.now()+60000};
  const name=nativeEntry(request.type);
  const script=join(dir,'command.docbuilder');
  await writeFile(script,`builder.SetTmpFolder(${JSON.stringify(dir)});\nbuilder.OpenFile(${JSON.stringify(input)});\nif(typeof TextEncoder==='undefined')window.TextEncoder=function(){this.encode=function(text){var bytes=[];for(var i=0;i<text.length;i++){var c=text.charCodeAt(i);if(c>=0xd800&&c<=0xdbff&&i+1<text.length&&text.charCodeAt(i+1)>=0xdc00&&text.charCodeAt(i+1)<=0xdfff)c=0x10000+((c-0xd800)<<10)+(text.charCodeAt(++i)-0xdc00);else if(c>=0xd800&&c<=0xdfff)c=0xfffd;if(c<128)bytes.push(c);else if(c<2048)bytes.push(192|(c>>6),128|(c&63));else if(c<65536)bytes.push(224|(c>>12),128|((c>>6)&63),128|(c&63));else bytes.push(240|(c>>18),128|((c>>12)&63),128|((c>>6)&63),128|(c&63));}return new Uint8Array(bytes);};};\n${recalculate?'Api.GetDocument().ForceRecalculate();\n':''}Asc.scope={agentRequest:${JSON.stringify(packet)}};\n${await nativeBundle()}\nvar result=window.${name}();\nconsole.log("ONLYOFFICE_RESULT:"+JSON.stringify(result));\n${output?`builder.SaveFile("docx", ${JSON.stringify(output)});\n`:''}builder.CloseFile();\n`,{mode:0o600});
  const {stdout,stderr}=await run(join(this.config.builder,'docbuilder'),['--work-directory='+this.config.builder,'--fonts-system=false','--fonts-dir='+join(this.config.builder,'fonts'),script],{timeout:70000,maxBuffer:MAX_RESPONSE*2,cwd:dir});
  const encoded=(stdout+'\n'+stderr).split('\n').find(line=>line.startsWith('ONLYOFFICE_RESULT:'));
  if(!encoded)throw failure('BUILDER_FAILED','Builder did not confirm execution.');
  const result=JSON.parse(encoded.slice('ONLYOFFICE_RESULT:'.length));
  if(Buffer.byteLength(JSON.stringify(result))>MAX_RESPONSE-2048)throw failure('RESULT_SIZE','Use smaller query pages.');
  return result;
 }
 async query(id,request){
  validateRequest(request,'query');
  const {path}=this.get(id);this.reserve(path,request);let dir;
  try {
   await this.assertClosed(path);dir=await mkdtemp(join(this.root,'.onlyoffice-builder-'));
   const input=join(dir,'input.docx'),before=await this.helper('snapshot',path,input);
   // Content queries can depend on layout even when their displayed text agrees.
   const recalculate=request.type!=='styles'&&request.type!=='comments';
   const result=await this.invoke(input,null,request,builderEpoch(before),dir,{recalculate});
   if(result.execution!=='applied')throw failure(result.error.code,result.error.message);
   return {mode:'builder',...result.data};
  } finally {this.busy.delete(path);if(dir)await rm(dir,{recursive:true,force:true});}
 }
 reserve(path,request){
  if(EDITOR_ONLY.includes(request.type)||request.editorId)throw failure('UNSUPPORTED_OPERATION','No editor selection exists in builder mode.');
  if(this.busy.has(path))throw failure('DOCUMENT_BUSY','A Builder operation is already running.',409);
  this.busy.add(path);
 }
 async reconcilePath(path){for(const job of this.jobs.values())if(job.path===path&&job.execution==='unknown')await this.reconcile(job);}

 async reconcile(job){
  if(!job)throw failure('NOT_FOUND','Builder command not found.',404);
  if(job.execution!=='unknown')return job;
  let current;try{current=await diskEvidence(job.path);}catch{return job;}
  if(job.before&&['hash','identity','size','mtimeNs'].every(k=>current[k]===job.before[k])){
   job.execution='rejected';job.save='failed';job.error={code:'INTERRUPTED',message:'The original is unchanged; the write did not happen.'};
  }else if(job.expected&&current.hash===job.expected.hash&&current.size===job.expected.size){
   job.execution='applied';job.save='saved';delete job.error;
  }else job.error={code:'FRESH_OPEN_REQUIRED',message:'The file changed. Explicitly open it again before a new edit.'};
  await this.persist(job);return job;
 }
 async command(id){return this.reconcile(this.jobs.get(id));}
 async submit(id,request,key){
  validateRequest(request,'command');if(!/^[A-Za-z0-9_.:-]{8,128}$/.test(key||''))throw failure('IDEMPOTENCY_KEY','A stable idempotency key is required.');
  const doc=this.get(id),argumentHash=digest(JSON.stringify(request));
  const previous=[...this.jobs.values()].find(j=>j.path===doc.path&&j.idempotencyKey===key);
  if(previous){if(previous.argumentHash!==argumentHash)throw failure('IDEMPOTENCY_CONFLICT','Key belongs to another request.',409);return this.reconcile(previous);}
  await this.reconcilePath(doc.path);
  const uncertain=[...this.jobs.values()].filter(j=>j.path===doc.path&&['pending','unknown'].includes(j.execution));
  if(uncertain.some(j=>j.execution==='pending')||uncertain.length&&doc.recoverySnapshot!==JSON.stringify(await diskEvidence(doc.path)))throw failure('EXECUTION_UNKNOWN','Explicitly open the current file before editing.',409);
  const job={id:randomUUID(),documentId:id,path:doc.path,idempotencyKey:key,argumentHash,mode:'builder',execution:'pending',save:'not_requested'};
  this.jobs.set(job.id,job);
  await this.persist(job);
  try{Object.assign(job,await this.write(id,request,job));}catch(error){Object.assign(job,{execution:'rejected',save:'failed',error:{code:error.code||'BUILDER_FAILED',message:error.message}});}
  if(job.save==='saved'&&doc.recoverySnapshot){
   const current=await diskEvidence(doc.path).catch(()=>null);
   if(current&&current.hash===job.expected?.hash&&current.size===job.expected.size)doc.recoverySnapshot=JSON.stringify(current);
  }
  await this.persist(job);return job;
 }
 async persist(job){await atomicWrite(join(this.root,job.id+'.json'),JSON.stringify(job));}
 async write(id,request,job){
  const doc=this.get(id),path=doc.path;
  this.reserve(path,request);let dir,keep=false;
  try{
   await this.assertClosed(path);
   dir=await mkdtemp(join(dirname(path),'.onlyoffice-builder-'));
   const input=join(dir,'input.docx'),output=dir+'.recovery.docx';
   job.recovery=output;await this.persist(job);
   const initial=await fileStamp(path),before=await this.helper('snapshot',path,input),after=await fileStamp(path),epoch=builderEpoch(before);
   if(!sameStamp(initial,after)||before.identity!==after.identity||before.size!==after.size)throw failure('CONFLICT','File changed while snapshotting.',409);
   job.before={...after,hash:before.hash};await this.persist(job);
   const result=await this.invoke(input,output,request,epoch,dir);
   if(result.execution!=='applied'){keep=true;return {mode:'builder',execution:'rejected',save:'not_requested',error:result.error,recovery:output};}
   await validateDocument(output,'docx');
   const reopened=await this.invoke(output,null,{type:'read',limit:1},epoch,dir);
   if(reopened.execution!=='applied')throw failure('INVALID_RESULT','Builder could not reopen its output.');
   await this.assertClosed(path);
   // The native helper coordinates, compares SHA-256 + resource identity and
   // atomically replaces in one NSFileCoordinator write accessor.
   const expected=await diskEvidence(output);job.expected={hash:expected.hash,size:expected.size};
   job.execution='applied';job.save='pending';await this.persist(job);
   await this.helper('replace',path,output,before.hash,before.identity);
   job.save='saved';await this.persist(job);
   return {mode:'builder',execution:'applied',save:'saved',result:result.data,recovery:null};
  }catch(error){
   keep=Boolean(dir);
   if(job.save==='pending'&&error.code!=='CONFLICT'){job.execution='unknown';job.save='failed';await this.reconcile(job);if(job.save==='saved')keep=false;return {...job,recovery:job.save==='saved'?null:job.recovery};}
   return {mode:'builder',execution:job.execution==='applied'?'applied':'rejected',save:'failed',error:{code:error.code||'BUILDER_FAILED',message:error.message},recovery:dir?(await stat(dir+'.recovery.docx').then(()=>dir+'.recovery.docx',()=>join(dir,'input.docx'))):null};
  }finally{this.busy.delete(path);if(dir&&!keep){await rm(dir,{recursive:true,force:true});await rm(dir+'.recovery.docx',{force:true});}}
 }
}
