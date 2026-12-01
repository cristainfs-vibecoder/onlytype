import { removeDeadLock } from './process-lock.mjs';
import { spawn } from 'node:child_process';
import { watch } from 'node:fs';
import { readFile, mkdir, open, stat, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const starts=new Map();
export function ensureDesktopBridge(config,options) {
  const key=JSON.stringify([config.data,config.origin,config.app]);
  if(!starts.has(key))starts.set(key,startDesktopBridge(config,options).finally(()=>starts.delete(key)));
  return starts.get(key);
}
async function startDesktopBridge(config,{spawnBridge=spawn}={}) {
  const directory=join(config.data,'agent');
  await mkdir(directory,{recursive:true,mode:0o700});
  async function healthy() {
    try {
      const {secret}=JSON.parse(await readFile(join(directory,'credentials.json'),'utf8'));
      const response=await fetch(config.origin+'/health',{headers:{authorization:'Bearer '+secret},signal:AbortSignal.timeout(1000)});
      const value=await response.json();
      return response.ok&&value.mode==='desktop'&&value.app===config.app&&value.data===config.data;
    }catch{return false;}
  }
  if(await healthy())return;
  const lock=join(directory,'bridge.lock');
  try{await removeDeadLock(lock);}catch(error){if(!['LOCK_ACTIVE','LOCK_STARTING','EEXIST'].includes(error.code))throw error;}
  const log=join(directory,'bridge.log');
  if((await stat(log).catch(e=>{if(e.code!=='ENOENT')throw e;}))?.size>1048576)await rename(log,log+'.1');
  const stderr=await open(log,'a',0o600);
  try {
  await new Promise((resolve,reject)=>{
    let checking=false,recheck=false,done=false,child;
    const finish=error=>{if(done)return;done=true;clearTimeout(timer);watcher.close();if(child?.connected)child.disconnect();child?.unref();error?reject(error):resolve();};
    const check=async()=>{if(done)return;if(checking){recheck=true;return;}checking=true;const ready=await healthy();checking=false;if(ready)finish();else if(recheck){recheck=false;void check();}};
    const watcher=watch(directory,()=>void check());
    const timer=setTimeout(()=>finish(Error('Desktop bridge did not start. Check the app, data directory, port, and bridge lock. See agent/bridge.log.')),10000);
    child=spawnBridge(process.execPath,[fileURLToPath(new URL('./agent-bridge.mjs',import.meta.url))],{detached:true,env:{...process.env,ONLYOFFICE_DESKTOP_APP:config.app,ONLYOFFICE_DESKTOP_PORT:String(config.port),ONLYOFFICE_DATA:config.data,ONLYOFFICE_DESKTOP_IDLE_MS:String(config.idle),...(config.builder?{ONLYOFFICE_BUILDER:config.builder}:{}),...(config.filesHelper?{ONLYOFFICE_FILES_HELPER:config.filesHelper}:{})},stdio:['ignore','ignore',stderr.fd,'ipc']});
    child.on('message',()=>void check());child.on('error',finish);child.on('exit',()=>void check());
    void check();
  });
  } finally { await stderr.close(); }
}
