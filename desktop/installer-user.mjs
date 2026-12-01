// This entry point must run as the console user, including recovery.
import { rm, open } from 'node:fs/promises';
import { constants } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname, isAbsolute } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { userNoLinks, userDirectory, userFile, userSecret } from './user-files.mjs';
import { atomicWrite } from '../server/files.mjs';
const run=promisify(execFile);
export async function userInstall({action,home,uid}, { preferences = async plist => {
 for(const key of ['SUEnableAutomaticChecks','SUAutomaticallyUpdate'])await run('/usr/bin/defaults',['write',plist,key,'-bool','false']);
 // Seed the interface language and theme only when the user has not chosen them.
 for(const [key,value] of [['asc_user_ui_lang','pt-BR'],['asc_user_ui_theme','theme-dark']]){
  const chosen=await run('/usr/bin/defaults',['read',plist,key]).then(()=>true,error=>{if(error.code!==1)throw error;return false;});
  if(!chosen)await run('/usr/bin/defaults',['write',plist,key,'-string',value]);
 }
} } = {}){
 if(process.getuid()===0||process.getuid()!==uid||!isAbsolute(home))throw Error('Console user privileges required');
 const data=join(home,'Library/Application Support/ONLYOFFICE Camada'),secret=join(data,'agent/desktop-secret.json'),plist=join(home,'Library/Preferences/asc.onlyoffice.ONLYOFFICE.plist'),journal=join(data,'installer-user.json');
 // An unsuccessful prepare may never have created a user journal. Recovery in
 // that case must not inspect the attacker-planted secret/plist a second time.
 if(['rollback','commit'].includes(action)&&!await userFile(journal))return {};
 // Validate every target before mkdir, capture, read, chmod or preference writes.
 for(const path of [data,secret,plist,journal])await userNoLinks(path);
 const paths=[secret,plist];
 if(action==='check'){for(const path of [...paths,journal])await userFile(path);return {};}
 if(action==='prepare'){
  if(await userFile(journal))throw Error('Pending user installer transaction requires recovery');
  const files=[];for(const path of paths){const file=await userFile(path);files.push(file?{bytes:file.bytes.toString('base64'),mode:file.mode}:null);}
  await userDirectory(data);await atomicWrite(journal,JSON.stringify(files));
  return {secret:await userSecret(dirname(secret))};
 }
 if(action==='preferences'){
  await userDirectory(dirname(plist));
  await preferences(plist);
  return {};
 }
 if(!['rollback','commit'].includes(action))throw Error('Invalid user installer action');
 const saved=await userFile(journal);if(!saved)return {};
 if(action==='rollback'){
  const files=JSON.parse(saved.bytes);if(!Array.isArray(files)||files.length!==paths.length)throw Error('Invalid user transaction');
  for(let i=0;i<paths.length;i++){
   const path=paths[i],file=files[i];await userNoLinks(path);await userFile(path);
   if(file===null)await rm(path,{force:true});else{if(typeof file.bytes!=='string'||!Number.isInteger(file.mode)||(file.mode&~0o777)!==0)throw Error('Invalid user file metadata');await userDirectory(dirname(path));await atomicWrite(path,Buffer.from(file.bytes,'base64'));const handle=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);try{await handle.chmod(file.mode);}finally{await handle.close();}}
  }
 }
 await rm(journal,{force:true});return {};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await userInstall(JSON.parse(process.argv[2]))));}catch(error){console.error(error.message);process.exitCode=1;}
}
