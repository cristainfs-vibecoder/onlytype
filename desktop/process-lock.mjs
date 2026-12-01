import { mkdir, readFile, rm, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { atomicWrite } from '../server/files.mjs';
const run=promisify(execFile);
async function processStart(pid){
 try{process.kill(pid,0);}catch(error){if(error.code==='ESRCH')return null;throw error;}
 try{return (await run('/bin/ps',['-p',String(pid),'-o','lstart='])).stdout.trim()||null;}
 catch(error){if(error.code===1)return null;throw error;}
}
export async function removeDeadLock(lock,{startingTimeout=1500}={}){
 const deadline=Date.now()+startingTimeout;
 for(;;){
  let raw;
  try{raw=await readFile(join(lock,'pid'),'utf8');}catch(error){
   if(error.code!=='ENOENT')throw error;
   // A directory without its owner is still starting.
   if(!await lstat(lock).catch(e=>{if(e.code!=='ENOENT')throw e;}))return;
  }
  if(!raw?.trim()){
   if(Date.now()>=deadline)throw Object.assign(Error('Process lock is starting; owner not yet recorded.'),{code:'LOCK_STARTING'});
   await delay(Math.min(50,Math.max(1,deadline-Date.now())));continue;
  }
  let owner;try{owner=JSON.parse(raw);}catch{throw Error('Invalid process lock owner');}
  if(!owner||!Number.isSafeInteger(owner.pid)||owner.pid<=1||typeof owner.startedAt!=='string'||!owner.startedAt)throw Error('Invalid process lock owner');
  const current=await processStart(owner.pid);
  if(current===owner.startedAt)throw Object.assign(Error('Another process is active.'),{code:'LOCK_ACTIVE'});
  // Serialize reclaimers while proving the recorded owner has gone.
  let release;
  try{release=await acquireProcessLock(join(lock,'reclaim'),{startingTimeout});}
  catch(error){if(error.code==='ENOENT')return;throw error;}
  try{
   if(await readFile(join(lock,'pid'),'utf8')!==raw)throw Error('Process lock owner changed.');
   await rm(lock,{recursive:true});return;
  }finally{await release();}
 }
}
export async function acquireProcessLock(lock,options){
 await removeDeadLock(lock,options);await mkdir(lock);
 const owner=JSON.stringify({pid:process.pid,startedAt:await processStart(process.pid)});
 try{await atomicWrite(join(lock,'pid'),owner);}catch(error){await rm(lock,{recursive:true,force:true});throw error;}
 return async()=>{if(await readFile(join(lock,'pid'),'utf8').catch(()=>null)===owner)await rm(lock,{recursive:true,force:true});};
}
