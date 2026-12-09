import { desktopPaths } from './paths.mjs';
import { composeLayer, applyLayer } from './layer.mjs';
import { noLinks, inventory, verifySignature as signature, adhocSign, assertAppClosed, officialDmg } from './platform.mjs';
import { sha256 } from '../scripts/release-manifest.mjs';
import { assertSecret } from './user-files.mjs';
export { inventory } from './platform.mjs';
import { readFile, mkdir, lstat, rename, rm, chmod, chown, realpath, readlink } from 'node:fs/promises';
import { join, resolve, isAbsolute, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { optional, applyFiles } from './files.mjs';
import { agentLayer } from './agent-layer.mjs';
import { acquireProcessLock } from './process-lock.mjs';
import { atomicWrite } from '../server/files.mjs';
import { initializeBuilderFonts } from './builder-fonts.mjs';
const run=promisify(execFile),pin=JSON.parse(await readFile(new URL('./manifest.json',import.meta.url)));
export function installPaths(root='/') {
 if(!isAbsolute(root))throw Error('DESTROOT must be absolute');root=resolve(root);
 const {data,app}=desktopPaths({root});
 return {app,data,payload:join(data,'payload'),backup:join(data,'official-backup/ONLYOFFICE.app'),state:join(data,'state.json'),transaction:join(data,'transaction.json'),previous:join(data,'previous.app'),previousPayload:join(data,'previous-payload'),stage:join(data,'staging'),lock:join(data,'install.lock'),command:join(root,'usr/local/bin/onlyoffice-camada'),mcp:join(root,'usr/local/bin/onlyoffice-mcp-camada')};
}
export function classifyApp(info,recorded=false){
 if(!info)return 'missing';
 if(info.id==='local.onlyoffice.desktop')throw Error('Migration required: the old OnlyOffice app occupies this path. Nothing was changed.');
 if(info.id!==pin.bundleId||info.version!==pin.version||info.build!==pin.build||!recorded&&info.team!=='2WH24U26GJ')throw Error('Application is not the pinned official version/build/team.');
 return recorded?'applied':'official';
}
const exists=async path=>Boolean(await lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e;}));
async function infoAt(app){
 if(!await exists(app))return null;
 const info=join(app,'Contents/Info.plist');
 const raw=JSON.parse((await run('/usr/bin/plutil',['-convert','json','-o','-',info])).stdout);
 const result={id:raw.CFBundleIdentifier,version:raw.CFBundleShortVersionString,build:raw.CFBundleVersion};
 if(result.id==='local.onlyoffice.desktop')return result;
 const signature=await run('/usr/bin/codesign',['-dv','--verbose=4',app]);result.team=/TeamIdentifier=(.*)/.exec(signature.stderr)?.[1];return result;
}
async function clone(source,target){await mkdir(dirname(target),{recursive:true});await run('/bin/cp',['-cR',source,target],{maxBuffer:65536});}
async function verifyHashes(root,files){
 for(const [path,hash]of Object.entries(files)) {
  if(typeof hash==='object'&&hash?.link) {
   if(await readlink(join(root,path))!==hash.link||!(await realpath(join(root,path))).startsWith(resolve(root)+'/'))throw Error('Bundle link mismatch: '+path);
  } else {
   await noLinks(join(root,path));
   if(await sha256(join(root,path))!==hash)throw Error('Hash mismatch: '+path);
  }
 }
}
async function payloadHashes(payload){
 const files=JSON.parse(await readFile(join(payload,'payload-hashes.json'),'utf8'));
 if(!files||typeof files!=='object'||Array.isArray(files)||!Object.keys(files).length)throw Error('Invalid payload-hashes.json. Nothing was changed.');
 return files;
}
async function verifyInstalled(p,state){if(!state)throw Error('No recorded layer state.');await verifyHashes(p.app,state.files);await signature(p.app);await verifyHashes(p.payload,state.payloadFiles);}
export async function finishTransaction(p,{remove=rm}={}){
 for(const path of [p.previous,p.previousPayload,p.stage]){await noLinks(path);await remove(path,{recursive:true,force:true});}
 await remove(p.transaction,{force:true});
}
export async function clearStaleStage(p){
 if(!await exists(p.transaction)){await noLinks(p.stage);await rm(p.stage,{recursive:true,force:true});}
}
export async function restoreTransaction(p){
 const raw=await optional(p.transaction);if(!raw)return;
 const txn=JSON.parse(raw);
 // Recovery is restricted to the three system-owned side files.
 for(const file of txn.sideFiles||[])if(![p.state,p.command,p.mcp].includes(file.path))throw Error('Root transaction may restore only system files.');
 if(txn.committed){if(txn.user)await userStep(txn.user,'commit');await finishTransaction(p);return;}
 if(txn.user)await userStep(txn.user,'rollback');
 if(await exists(p.previous)){await rm(p.app,{recursive:true,force:true});await rename(p.previous,p.app);}
 else if(!txn.hadApp)await rm(p.app,{recursive:true,force:true});
 for(const file of txn.sideFiles||[]){await noLinks(file.path);if(file.bytes===null)await rm(file.path,{force:true});else {await atomicWrite(file.path,Buffer.from(file.bytes,'base64'));await chmod(file.path,file.mode);await chown(file.path,file.uid,file.gid);}}
 if(await exists(p.previousPayload)){await rm(p.payload,{recursive:true,force:true});await rename(p.previousPayload,p.payload);}else if(!txn.hadPayload)await rm(p.payload,{recursive:true,force:true});
 if(!txn.hadBackup)await rm(dirname(p.backup),{recursive:true,force:true});
 await rm(p.stage,{recursive:true,force:true});await rm(p.transaction,{force:true});
}
async function officialSource(p,env){
 const source=join(p.stage,'official.app');
 await officialDmg({dmg:env.ONLYOFFICE_DMG?resolve(env.ONLYOFFICE_DMG):join(p.stage,'official.dmg'),mount:join(p.stage,'mount'),pin,use:app=>clone(app,source)});
 return source;
}
async function userContext(root,env){
 if(root!=='/'){if(process.getuid()===0)throw Error('Fake-root tests must run without root privileges');return {home:join(root,'Users/test'),uid:process.getuid(),gid:process.getgid()};}
 const user=(await run('/usr/bin/stat',['-f','%Su','/dev/console'])).stdout.trim();
 if(!user||['root','loginwindow'].includes(user))throw Error('A logged-in console user is required.');
 const uid=Number((await run('/usr/bin/id',['-u',user])).stdout),gid=Number((await run('/usr/bin/id',['-g',user])).stdout);
 const home=(await run('/usr/bin/dscl',['.','-read','/Users/'+user,'NFSHomeDirectory'])).stdout.trim().replace(/^NFSHomeDirectory:\s*/,'');
 if(!isAbsolute(home))throw Error('Invalid console user home.');return {home,uid,gid};
}
async function userStep(user,action){
 const node=user.node||process.execPath,args=[user.script||fileURLToPath(new URL('./installer-user.mjs',import.meta.url)),JSON.stringify({...user,action})];
 // A minimal environment also prevents root Node options from reaching the user
 // process. No user file or journal is read by this process.
 const env={PATH:'/usr/bin:/bin:/usr/sbin:/sbin',HOME:user.home};
 const result=process.getuid()===0
  ?await run('/bin/launchctl',['asuser',String(user.uid),'/usr/bin/sudo','-H','-u','#'+user.uid,'/usr/bin/env','-i','PATH='+env.PATH,'HOME='+env.HOME,node,...args],{env,maxBuffer:65536})
  :await run(node,args,{env,maxBuffer:65536});
 return JSON.parse(result.stdout);
}
export async function install({action='apply',root=process.env.DESTROOT||'/',payload,env=process.env,checkpoint=async()=>{}}={}) {
 if(action==='aplicar')action='apply';else if(action==='verificar')action='verify';else if(action==='restaurar')action='restore';
 root=resolve(root);const p=installPaths(root),infoCache=new Map();
 const appInfo=async app=>{
  const stamps=await Promise.all(['Info.plist','MacOS/ONLYOFFICE','_CodeSignature/CodeResources'].map(async name=>{
   const s=await lstat(join(app,'Contents',name),{bigint:true}).catch(e=>{if(e.code!=='ENOENT')throw e;});
   return s?[s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs].join(':'):null;
  }));
  const key=JSON.stringify(stamps),cached=infoCache.get(app);
  if(cached?.key!==key)infoCache.set(app,{key,value:infoAt(app)});
  return infoCache.get(app).value;
 };
 if(!['apply','verify','restore','status'].includes(action))throw Error('Use apply, verify, restore or status.');
 await noLinks(p.app);await noLinks(p.data);
 // This gate runs before mkdir, transaction recovery, preferences or payload writes.
 const info=await appInfo(p.app);if(info?.id==='local.onlyoffice.desktop')classifyApp(info);
 let stateBytes=await optional(p.state),state=stateBytes?JSON.parse(stateBytes):null;
 if(action==='status')return {app:p.app,state:state?'applied':info?'official-or-unknown':'missing',interrupted:await exists(p.transaction)};
 if(action==='verify'){classifyApp(info,true);await verifyInstalled(p,state);return {verified:true};}
 await assertAppClosed(p.app);
 await mkdir(p.data,{recursive:true});
 const releaseLock=await acquireProcessLock(p.lock);
 try{
  if(await exists(p.transaction)){await restoreTransaction(p);infoCache.delete(p.app);}
  await clearStaleStage(p);
  stateBytes=await optional(p.state);state=stateBytes?JSON.parse(stateBytes):null;
  let upgrade=false;
  if(state&&action==='apply'){
   await verifyInstalled(p,state);
   const incoming=payload&&JSON.stringify(await payloadHashes(payload));
   if(!incoming||[state.sourcePayloadFiles,state.payloadFiles].some(files=>JSON.stringify(files)===incoming))return {verified:true,idempotent:true};
   // A different, verified layer is replaced in this same transaction: the
   // candidate is rebuilt from the official backup, never from the layered app.
   await noLinks(p.backup);if(classifyApp(await appInfo(p.backup))!=='official')throw Error('The official backup is missing or does not match this package. Nothing was changed.');
   upgrade=true;
  }
  classifyApp(await appInfo(p.app),Boolean(state));
  if(action==='restore'){if(!state)throw Error('No applied layer to restore.');await verifyInstalled(p,state);}
  const user=await userContext(root,env);
  await noLinks(p.command);await noLinks(p.mcp);
  await mkdir(p.stage);
  const sideFiles=[];for(const path of [p.state,p.command,p.mcp]){await noLinks(path);const meta=await lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e;});if(meta&&!meta.isFile())throw Error('System regular file required: '+path);const bytes=meta?await readFile(path):null;sideFiles.push({path,bytes:bytes?.toString('base64')??null,mode:meta?.mode,uid:meta?.uid,gid:meta?.gid});}
  const txn={hadApp:await exists(p.app),hadPayload:await exists(p.payload),hadBackup:await exists(p.backup),sideFiles};
  await atomicWrite(p.transaction,JSON.stringify(txn));
  const candidate=join(p.stage,'ONLYOFFICE.app');
  if(action==='restore'){
   classifyApp(await appInfo(p.backup));await signature(p.backup);await clone(p.backup,candidate);
  }else{
   if(!payload)throw Error('Payload directory is required.');
   const sourcePayloadFiles=await payloadHashes(payload);await verifyHashes(payload,sourcePayloadFiles);
   const source=upgrade?p.backup:txn.hadApp?p.app:await officialSource(p,env);classifyApp(await appInfo(source));await signature(source);
   await clone(source,candidate);
   const layer=await composeLayer({payload});
   await applyLayer({app:candidate,backup:join(p.stage,'web-journal'),nativeBackup:join(p.stage,'native-journal'),nativeRoot:join(payload,'native'),pin,layer});
   // Publish the root-owned, readable runtime before dropping privileges. The
   // package extraction directory may be private to Installer's root process.
   await clone(payload,join(p.stage,'payload'));
   if(txn.hadPayload)await rename(p.payload,p.previousPayload);
   await rename(join(p.stage,'payload'),p.payload);
   const payloadFiles=await initializeBuilderFonts(p.payload,{execute:run});
   user.node=join(p.payload,'runtime/node');user.script=join(p.payload,'code/desktop/installer-user.mjs');
   await userStep(user,'check');
   txn.user=user;await atomicWrite(p.transaction,JSON.stringify(txn));
   const {secret}=await userStep(user,'prepare');
   assertSecret(secret);
   const agent=await agentLayer({secret,origin:'http://127.0.0.1:47617'});
   await applyFiles(candidate,join(p.stage,'agent-journal'),Object.fromEntries(Object.keys(agent).map(n=>[n,null])),agent);
   const configName=Object.keys(agent).find(n=>n.endsWith('/config.js'));await chmod(join(candidate,configName),0o600);await chown(join(candidate,configName),user.uid,user.gid);
   await adhocSign(candidate);
   if(!txn.hadBackup){await clone(source,p.backup);await signature(p.backup);}
   const runtime=join(p.payload,'code'),node=join(p.payload,'runtime/node');
   const quote=s=>"'"+s.replaceAll("'","'\\''")+"'";
   const command=`#!/bin/sh\nset -eu\nPATH=/usr/bin:/bin:/usr/sbin:/sbin; export PATH\numask 022\nunset NODE_OPTIONS NODE_PATH DYLD_INSERT_LIBRARIES DYLD_LIBRARY_PATH DYLD_FRAMEWORK_PATH\n${await readFile(join(p.payload,'runtime/check-node.sh'),'utf8')}\ncheck_node ${quote(node)}\nexec ${quote(node)} ${quote(join(runtime,'desktop/installer.mjs'))} "\${1:-status}"\n`;
   const mcp=`#!/bin/sh\nexport ONLYOFFICE_MODE=desktop\nexport ONLYOFFICE_DESKTOP_APP=${quote(p.app)}\nexport ONLYOFFICE_DATA="$HOME/Library/Application Support/ONLYOFFICE Camada"\nexport ONLYOFFICE_BUILDER=${quote(join(p.payload,'builder'))}\nexport ONLYOFFICE_FILES_HELPER=${quote(join(p.payload,'onlyoffice-files'))}\nexec ${quote(node)} ${quote(join(runtime,'desktop/mcp.mjs'))}\n`;
   for(const [path,bytes]of [[p.command,command],[p.mcp,mcp]]){await mkdir(dirname(path),{recursive:true});await atomicWrite(path,bytes);await chmod(path,0o755);}
   const files=await inventory(candidate);// Hashes only: readable so status and verify work without sudo.
   await atomicWrite(p.state,JSON.stringify({version:pin.version,build:pin.build,files,payloadFiles,sourcePayloadFiles}),undefined,{mode:0o644});
  }
  await signature(candidate);
  await checkpoint('before-swap');
  await assertAppClosed(p.app);
  if(await exists(p.app))await rename(p.app,p.previous);
  await checkpoint('after-move');
  await mkdir(dirname(p.app),{recursive:true});await rename(candidate,p.app);
  await signature(p.app);
  if(action==='restore'){
   await rm(p.state,{force:true});
  }else await userStep(user,'preferences');
  await atomicWrite(p.transaction,JSON.stringify({...txn,committed:true}));
  if(txn.user)await userStep(user,'commit');
  await finishTransaction(p);
  return {action,verified:true,app:p.app,backup:p.backup};
 }catch(error){await restoreTransaction(p);throw error;}finally{await releaseLock();}
}
if(process.argv[1]&&await realpath(process.argv[1]).catch(()=>null)===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await install({action:process.argv[2],payload:process.env.ONLYOFFICE_LAYER_PAYLOAD||fileURLToPath(new URL('../../',import.meta.url))})));}
 catch(error){console.error(error.message);process.exitCode=1;}
}
