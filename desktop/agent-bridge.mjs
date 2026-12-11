import { bodyJSON } from '../server/http.mjs';
import { acquireProcessLock } from './process-lock.mjs';
import { createServer } from 'node:http';
import { readFile, writeFile, realpath, stat, lstat, mkdtemp, copyFile, link, chmod, rm, constants } from 'node:fs/promises';
import { join, dirname, basename, extname, isAbsolute, normalize } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { DesktopAgent, canonicalPath } from './agent-service.mjs';
import { desktopConfig } from './agent-config.mjs';
import { authorizePlugin } from './agent-logic.mjs';
import { failure } from '../server/files.mjs';
import { MAX_RESPONSE } from '../shared/agent-contract.mjs';
import { BuilderService, chooseMode } from './builder.mjs';
const run=promisify(execFile);
const body = request => bodyJSON(request, MAX_RESPONSE + 8192);
export async function createDesktopBridge(config,{openFile=path=>run('/usr/bin/open',['-a',config.app,path]),readPreference=(domain,key)=>run('/usr/bin/defaults',['read',domain,key]).then(({stdout})=>stdout.trim())}={}) {
  const secret=JSON.parse(await readFile(join(config.data,'agent/desktop-secret.json'),'utf8')).secret;
  const agent=new DesktopAgent(join(config.data,'agent'));await agent.init();
  const builder=new BuilderService(config,agent);await builder.init();
  let pendingOpens=0,idleTimer,closing=false;
  const track=async fn=>{pendingOpens++;activity();try{return await fn();}finally{pendingOpens--;activity();}};
  const dispatch=id=>builder.has(id)?{mode:'builder',service:builder}:{mode:'editor',service:agent};
  async function openDocument(path,requestedMode='auto') {
    path=await canonicalPath(path);
    const mode=chooseMode(path,requestedMode,[...agent.editors.values()]);
    if(mode==='builder')return builder.open(path);
    if(builder.busy.has(path))throw failure('DOCUMENT_BUSY','Builder is operating on this file.',409);
    if([...agent.editors.values()].some(e=>e.path===path)){const document=agent.documents().find(d=>d.path===path);agent.select(document.id);return {...document,mode:'editor'};}
    return track(async()=>{
      let timer,connected;
      try {
        const ready=new Promise((resolve,reject)=>{
          connected=p=>{if(p===path)resolve();};agent.events.on('connected',connected);
          timer=setTimeout(()=>reject(failure('EDITOR_TIMEOUT','The desktop plugin did not connect for this path.',504)),45000);
        });
        // Attach a rejection handler before opening can fail.
        ready.catch(()=>{});
        await openFile(path);
        if(![...agent.editors.values()].some(e=>e.path===path))await ready;
        const document=agent.documents().find(d=>d.path===path);agent.select(document.id);
        return {...document,mode:'editor'};
      }finally{clearTimeout(timer);agent.events.off('connected',connected);}
    });
  }
  async function createDocument(value) {
    if(typeof value.path!=='string'||!isAbsolute(value.path)||value.path.length>4096||value.path.includes('\0')||extname(value.path).toLowerCase()!=='.docx')throw failure('INVALID_PATH','An absolute new DOCX path is required.',400);
    let parent,path,dir,staging;
    try{
      const normalized=normalize(value.path);
      try{parent=await realpath(dirname(normalized));if(!(await stat(parent)).isDirectory())throw Error();}
      catch(error){if(['EACCES','EPERM','EROFS'].includes(error.code))throw error;throw failure('INVALID_PATH','The parent directory must already exist.',400);}
      path=join(parent,basename(normalized));
      const mode=chooseMode(path,value.mode ?? 'auto',[...agent.editors.values()]);
      if(await lstat(path).then(()=>true,error=>{if(error.code==='ENOENT')return false;throw error;}))throw failure('FILE_EXISTS','The target path already exists.',409);
      if(mode==='builder')await builder.assertAvailable();
      let source;
      if(value.template!==undefined){
        if(typeof value.template!=='string'||!['.docx','.dotx'].includes(extname(value.template).toLowerCase()))throw failure('INVALID_PATH','Choose an existing DOCX or DOTX template.',400);
        try{source=await canonicalPath(value.template);}
        catch(error){if(['ENOENT','ENOTDIR'].includes(error.code))throw failure('INVALID_PATH','Choose an existing DOCX or DOTX template.',400);throw error;}
      }else{
        const empty=join(config.app,'Contents/Resources/converter/empty');
        const preference=async(domain,key)=>{try{return String(await readPreference(domain,key)).trim();}catch{return '';}};
        const bundle=await preference(join(config.app,'Contents/Info.plist'),'CFBundleIdentifier');
        for(const [domain,key] of [[bundle,'asc_user_ui_lang'],['-g','AppleLocale']]){
          const locale=domain?(await preference(domain,key)).split('@')[0].replaceAll('_','-'):'';
          if(!/^[a-z]{2,3}(?:-[a-z0-9]+)*$/i.test(locale))continue;
          const localized=join(empty,locale,'new.docx');
          if(await stat(localized).then(s=>s.isFile(),error=>{if(error.code==='ENOENT')return false;throw error;})){source=localized;break;}
        }
        source??=join(empty,'default/new.docx');
      }
      dir=await mkdtemp(join(builder.root,'.onlyoffice-create-'));
      const output=join(dir,'new.docx');
      if(extname(source).toLowerCase()==='.dotx')await builder.convertTemplate(source,output);
      else await copyFile(source,output);
      staging=await mkdtemp(join(parent,'.onlyoffice-create-'));
      const staged=join(staging,'new.docx');await copyFile(output,staged);await chmod(staged,0o644);
      // Linking a completed file publishes it atomically and never replaces an existing entry.
      try{await link(staged,path);}
      catch(error){if(!['ENOTSUP','EPERM','EXDEV'].includes(error.code))throw error;await copyFile(staged,path,constants.COPYFILE_EXCL);}
    }catch(error){
      if(error.code==='EEXIST')throw failure('FILE_EXISTS','The target path already exists.',409);
      if(['EACCES','EPERM','EROFS'].includes(error.code))throw failure('PERMISSION_DENIED','Permission denied while creating the document.',403);
      throw error;
    }finally{if(staging)await rm(staging,{recursive:true,force:true});if(dir)await rm(dir,{recursive:true,force:true});}
    try{return {...await openDocument(path,value.mode ?? 'auto'),created:true,opened:true};}
    catch(error){return {created:true,path,opened:false,error:{code:error.code||'INTERNAL',message:error.message}};}
  }
  const server=createServer(async(request,response)=>{
    response.setHeader('cache-control','no-store');
    const reply=(value,status=200)=>{if(response.destroyed||response.writableEnded)return;const bytes=JSON.stringify(value);if(Buffer.byteLength(bytes)>MAX_RESPONSE)throw failure('RESULT_SIZE','Result too large.',413);response.writeHead(status,{'content-type':'application/json'});response.end(bytes);};
    try {
      if(request.headers.host!==`127.0.0.1:${config.port}`)throw failure('FORBIDDEN','Invalid host.',403);
      const url=new URL(request.url,config.origin),parts=url.pathname.split('/').filter(Boolean);
      if(parts[0]==='desktop') {
        authorizePlugin(request.headers,config.port,secret,request.method==='OPTIONS');
        response.setHeader('access-control-allow-origin','file://');response.setHeader('vary','Origin');
        if(request.method==='OPTIONS') {
          if(request.headers['access-control-request-method']!=='POST'||String(request.headers['access-control-request-headers']||'').toLowerCase().split(',').some(h=>!['authorization','content-type'].includes(h.trim())))throw failure('FORBIDDEN','Invalid preflight.',403);
          response.writeHead(204,{'access-control-max-age':'600','access-control-allow-methods':'POST','access-control-allow-headers':'authorization, content-type'});response.end();return;
        }
        if(request.method!=='POST'||parts.length!==2)throw failure('NOT_FOUND','Unknown desktop route.',404);
        const value=await body(request);
        if(parts[1]==='connect'){reply(await agent.attach(value.path,value.instanceId));return;}
        const editor=agent.editor(value.editorId);
        if(parts[1]==='disconnect'){await agent.disconnect(editor.editorId);reply({ok:true});return;}
        await agent.checkState(editor,value.state);
        if(parts[1]==='state'){reply({ok:true});return;}
        if(parts[1]==='result'){await agent.receipt(editor.editorId,value.receipt);reply({ok:true});return;}
        if(parts[1]==='poll') {
          if(editor.poll)throw failure('POLL_CONFLICT','A poll is already pending.',409);
          if(editor.queue.length){reply(editor.queue.shift());return;}
          let complete=false;
          const timer=setTimeout(()=>deliver(null),20000);
          const deliver=value=>{if(complete)return;complete=true;clearTimeout(timer);editor.poll=null;reply(value);};
          editor.poll=deliver;
          response.on('close',()=>{if(!complete){complete=true;clearTimeout(timer);editor.poll=null;void agent.disconnect(editor.editorId);}});
          return;
        }
        throw failure('NOT_FOUND','Unknown desktop route.',404);
      }
      agent.authorize(request,config.origin);
      activity();response.once('finish',activity);
      if(url.pathname==='/health'&&request.method==='GET'){reply({mode:'desktop',app:config.app,data:config.data});return;}
      if(parts.slice(0,3).join('/')!=='api/agent/v1')throw failure('NOT_FOUND','Unknown route.',404);
      if(parts.length===4&&parts[3]==='documents'&&request.method==='GET') {
        const all=[...agent.documents().map(d=>({...d,mode:'editor'})),...builder.documents.values()],from=Math.max(0,Number(url.searchParams.get('from'))||0),limit=Math.max(1,Math.min(50,Number(url.searchParams.get('limit'))||20));reply({documents:all.slice(from,from+limit),total:all.length,next:from+limit<all.length?from+limit:null});return;
      }
      if(parts.length===5&&parts[3]==='documents'&&parts[4]==='open'&&request.method==='POST') {
        const value=await body(request);if(Object.keys(value).some(k=>!['path','mode'].includes(k)))throw failure('INVALID_ARGUMENT','Only path and mode are accepted.',400);
        reply(await openDocument(value.path,value.mode ?? 'auto'));return;
      }
      if(parts.length===5&&parts[3]==='documents'&&parts[4]==='create'&&request.method==='POST') {
        const value=await body(request);if(Object.keys(value).some(k=>!['path','template','mode'].includes(k)))throw failure('INVALID_ARGUMENT','Only path, template and mode are accepted.',400);
        reply(await track(()=>createDocument(value)));return;
      }
      if(parts.length===6&&parts[3]==='documents') {
        const [, , , ,id,action]=parts;
        const {mode,service}=dispatch(id);
        const routes={
          'GET capabilities':async()=>({...await service.capabilities(id),mode}),
          'POST queries':async()=>({...await service.query(id,await body(request)),mode}),
          'POST commands':async()=>({...await service.submit(id,await body(request),request.headers['idempotency-key']),mode}),
        };
        const route=routes[request.method+' '+action];
        if(route){reply(await track(route),action==='commands'?202:200);return;}
      }
      if(parts[3]==='commands'&&parts[4]) {
        if(builder.jobs.has(parts[4])){if(request.method!=='GET')throw failure('UNSUPPORTED_OPERATION','Builder recovery requires inspecting the recovery file; edits are never replayed.');reply(await builder.command(parts[4]));return;}
        if(parts.length===5&&request.method==='GET'){reply({...url.searchParams.get('wait')==='true'?await agent.wait(parts[4]):agent.command(parts[4]),mode:'editor'});return;}
        if(parts.length===6&&parts[5]==='save'&&request.method==='POST'){await body(request);reply(await agent.resumeSave(parts[4]),202);return;}
      }
      throw failure('NOT_FOUND','Unknown route.',404);
    }catch(error){reply({error:error.code||'INTERNAL',message:error.message},error.status||500);}
  });
  server.on('upgrade',(_req,socket)=>socket.destroy());
  async function close(){if(closing)return;closing=true;clearTimeout(idleTimer);builder.close();await agent.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  function activity(){clearTimeout(idleTimer);if(!closing&&!pendingOpens&&!builder.busy.size&&!builder.documents.size&&!agent.editors.size&&!agent.pendingJobs.size)idleTimer=setTimeout(()=>void close(),config.idle);}
  agent.events.on('activity',activity);
  return {server,agent,close,async listen(){await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(config.port,'127.0.0.1',resolve);});activity();}};
}
if(process.argv[1]===fileURLToPath(import.meta.url)) {
  const config=desktopConfig(),lock=join(config.data,'agent/bridge.lock');
  const releaseLock=await acquireProcessLock(lock);
  try {
    const bridge=await createDesktopBridge(config);await bridge.listen();
    await writeFile(join(config.data, 'agent/bridge-ready.json'), JSON.stringify({pid:process.pid}), {mode:0o600});
    process.send?.({ready:true});
    if(process.connected)process.disconnect();
    const stop=()=>void bridge.close();process.once('SIGTERM',stop);process.once('SIGINT',stop);
    await new Promise(resolve=>bridge.server.once('close',resolve));
  }finally{await releaseLock();}
}
