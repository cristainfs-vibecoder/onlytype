import {Script} from 'node:vm';
import {readFile,writeFile,mkdir,rm,readdir} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {atomicWrite} from '../../server/files.mjs';
import {patchNotesController} from './patch.mjs';
import {nativeCacheTag} from '../contextual-indent/cache-tag.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
if(root!=='/Users/usuario/Developer/Aplicativos/ONLYOFFICE-testes/app/')throw Error('Use the single test instance');
const run=promisify(execFile), directory=join(root,'data/notes'), target='/var/www/onlyoffice/documentserver/web-apps/apps/documenteditor/main/app/controller/Links.js';
const originalHash='b990e5b449b0c896ac002320550660e8c98ee78c6b5da5927184e16336474314';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const optional=async path=>readFile(path).catch(error=>{if(error.code==='ENOENT')return null;throw error;});
const json=async path=>{const b=await optional(path);return b?JSON.parse(b):null;};
const docker=async(...args)=>(await run('docker',['--context','colima-onlyoffice',...args],{encoding:'buffer',timeout:30000,maxBuffer:2097152})).stdout;
async function put(path,bytes){const local=join(directory,'staging');await writeFile(local,bytes);await docker('cp',local,'onlyoffice-desktop-test:'+path+'.notes-new');await docker('exec','onlyoffice-desktop-test','sh','-ec','chmod 644 "$1"; mv "$1" "$2"','publish',path+'.notes-new',path);}
async function flush(revision){
 let tag=(await docker('exec','onlyoffice-desktop-test','cat','/var/www/onlyoffice/documentserver/.mac-fonts-cache-revision')).toString().trim();
 if(!/^[a-f0-9]{64}(?:_web_[a-f0-9]{16})?$/.test(tag))throw Error('Unknown fonts');
 for(const [name,prefix] of [['grid','grid'],['style-editor','style'],['header','header']]){const state=await json(join(root,'data',name,'state.json'));if(state?.ready)tag+='_'+prefix+'_'+state.revision;}
 tag+=nativeCacheTag(await json(join(root,'data/contextual-indent/state.json')));
 if(revision)tag+='_notes_'+revision;
 await docker('exec','onlyoffice-desktop-test','/usr/bin/documentserver-flush-cache.sh','--hash',tag);
}
const mode=process.argv[2]||'status', statePath=join(directory,'state.json');
if(!['enable','sync','disable','status','verify'].includes(mode))throw Error('Use enable, sync, disable, status or verify');
let state=await json(statePath);
if(mode==='status'){console.log(JSON.stringify(state||{ready:false}));process.exit(0);}
if(mode==='sync'&&!state?.ready&&!state?.installing)process.exit(0);
async function install(){
await mkdir(directory,{recursive:true});
const lock=join(root,'data/extensions-install.lock');await run('/usr/bin/shlock',['-p',String(process.pid),'-f',lock]);
try{
 if((await docker('exec','onlyoffice-desktop-test','dpkg-query','-W','-f=${Version}','onlyoffice-documentserver')).toString().trim()!=='10.0.0-169')throw Error('Unknown version');
 const current=await docker('exec','onlyoffice-desktop-test','cat',target), compressed=await docker('exec','onlyoffice-desktop-test','cat',target+'.gz');
 const accepted=[originalHash,state?.patched,state?.previousPatched];
 if(!accepted.includes(digest(current))||!accepted.includes(digest(gunzipSync(compressed))))throw Error('Unknown note interface; no overwrite');
 if(mode==='verify'){if(!state?.ready||digest(current)!==state.patched||digest(gunzipSync(compressed))!==state.patched)throw Error('Notes not installed');console.log(JSON.stringify({verified:true,revision:state.revision}));return;}
 const original=digest(current)===originalHash?current:await readFile(join(directory,'original.js'));
 if(digest(original)!==originalHash)throw Error('Invalid backup');
 const runtime=await readFile(join(root,'extensions/notes/runtime.js'),'utf8');
 const patched=Buffer.from(patchNotesController(original.toString(), runtime));
 new Script(patched.toString(),{filename:'Links.js'});
 const hash=digest(patched),revision=hash.slice(0,16);
 if(mode==='sync'&&!state.installing&&state.patched===hash&&digest(current)===hash){await flush(revision);console.log(JSON.stringify({verified:true,revision}));return;}
 try{if((await run('lsof',['-t','-iTCP:4351','-sTCP:LISTEN'])).stdout.trim())throw Error('Stop the test bridge first');}catch(error){if(error.code!==1)throw error;}
 for(const entry of await readdir(join(root,'data/sessions'),{withFileTypes:true})){if(!entry.isDirectory())continue;const session=await json(join(root,'data/sessions',entry.name,'session.json'));if(session&&(!session.closed||session.activeEditors||session.inflight||session.version>Math.max(session.committed||0,session.recovered||0)))throw Error('Close and save test editors first');}
 await writeFile(join(directory,'original.js'),original);if(!await optional(join(directory,'original.js.gz')))await writeFile(join(directory,'original.js.gz'),digest(gunzipSync(compressed))===originalHash?compressed:gzipSync(original));
 const before={plain:digest(current),gzip:digest(compressed)};await writeFile(join(directory,'before.js'),current);await writeFile(join(directory,'before.js.gz'),compressed);
 await atomicWrite(statePath,JSON.stringify({ready:false,installing:true,patched:hash,previousPatched:state?.patched,revision,before}));
 try{
  const bytes=mode==='disable'?original:patched;await put(target,bytes);await put(target+'.gz',mode==='disable'?await readFile(join(directory,'original.js.gz')):gzipSync(bytes));await flush(mode==='disable'?null:revision);
  await atomicWrite(statePath,JSON.stringify({ready:mode!=='disable',installing:false,version:'10.0.0-169',patched:hash,revision}));
 }catch(error){await put(target,current);await put(target+'.gz',compressed);await atomicWrite(statePath,JSON.stringify(state||{ready:false}));await flush(state?.ready?state.revision:null);throw error;}
 console.log(JSON.stringify({installed:mode!=='disable',revision}));
}finally{await rm(join(directory,'staging'),{force:true});await rm(lock,{force:true});}

}
await install();
