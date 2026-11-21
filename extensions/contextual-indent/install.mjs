import { layout, assertEngineRoot, readEngineImage } from '../../server/paths.mjs';
import {readFile,writeFile,mkdir,readdir,rm} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {installEngine,assets} from './install-core.mjs';
import {nativeCacheTag} from './cache-tag.mjs';
import {readRemoteIdentities} from './asset-identities.mjs';
assertEngineRoot();
const run=promisify(execFile),root=fileURLToPath(new URL('../../',import.meta.url)),directory=join(layout.dataRoot, 'contextual-indent');
const container=layout.container,base='/var/www/onlyoffice/documentserver/sdkjs/word/';
const stockHashes={'sdk-all.js':'1367619eca9d6348997ab46b67ee18d5389028af78832b12b43b656259e3d25c','sdk-all-min.js':'e47811041aa5c3470fc5c0920104ba94e93f47f9658d4547847b2fed0ed3e2a5'};
async function optional(path){try{return await readFile(path)}catch(e){if(e.code==='ENOENT')return null;throw e}}
async function stateAt(path){const bytes=await optional(path);return bytes?JSON.parse(bytes):null}
const docker=async(...args)=>(await run('docker',['--context',layout.context,...args],{encoding:'buffer',timeout:30000,maxBuffer:67108864})).stdout;
async function readRemote(path){const result=await docker('exec',container,'sh','-ec','if [ -f "$1" ]; then cat "$1"; else exit 44; fi','read',path).catch(e=>{if(e.code===44)return null;throw e});return result;}
async function putAsset(name,bytes){const file=join(directory,'staging');await writeFile(file,bytes,{mode:0o600});await docker('cp',file,container+':'+base+name+'.contextual-new');await docker('exec',container,'sh','-ec','chmod 644 "$1"; mv "$1" "$2"','install',base+name+'.contextual-new',base+name);}
async function ensureIdle(){
  try{if((await run('lsof',['-t',`-iTCP:${layout.bridgePort}`,'-sTCP:LISTEN'])).stdout.trim())throw Error('Stop the local bridge before changing its engine')}catch(e){if(e.code!==1)throw e}
  const sessions=join(layout.dataRoot, 'sessions');
  for(const e of await readdir(sessions,{withFileTypes:true}).catch(error=>{if(error.code==='ENOENT')return [];throw error})){
    if(!e.isDirectory()||!/^[a-f0-9-]{36}$/.test(e.name))continue;
    const s=await stateAt(join(sessions,e.name,'session.json'));
    if(s&&(!s.closed||s.activeEditors>0||s.inflight||s.version>Math.max(s.committed||0,s.recovered||0)))throw Error('Close editors and preserve pending changes before changing the local engine');
  }
}
async function flush(target){
  const fonts=(await readRemote('/var/www/onlyoffice/documentserver/.mac-fonts-cache-revision').then(b => b || readRemote('/var/www/onlyoffice/documentserver/.mac-fonts-revision'))).toString().trim();
  if(!/^[a-f0-9]{64}(?:_web_[a-f0-9]{16})?$/.test(fonts))throw Error('Unknown font cache revision');
  let tag=fonts;
  for(const [name,prefix]of [['grid','grid'],['style-editor','style'],['header','header']]){const s=await stateAt(join(layout.dataRoot,name,'state.json'));if(s?.ready&&/^[a-f0-9]{16}$/.test(s.revision))tag+='_'+prefix+'_'+s.revision;}
  tag+=nativeCacheTag(target);
  await docker('exec',container,'/usr/bin/documentserver-flush-cache.sh','--hash',tag);
}
const mode=process.argv[2]||'status';
if(!['status','enable','disable','verify','sync'].includes(mode))throw Error('Use status, enable, disable, verify or sync');
if(mode==='status'){console.log(JSON.stringify(await stateAt(join(directory,'state.json'))));process.exit(0)}
await mkdir(directory,{recursive:true,mode:0o700});const lock=join(layout.dataRoot, 'extensions-install.lock');let locked=false;
for(let n=0;n<40&&!locked;n++){try{await run('/usr/bin/shlock',['-p',String(process.pid),'-f',lock]);locked=true}catch(e){if(e.code!==1)throw e;await new Promise(resolve=>setTimeout(resolve,200));}}
if(!locked)throw Error('Another extension installation is running');
try{
  const image=readEngineImage();
  const acceptedImages=layout.packaged?await stateAt(join(layout.engineAssetsRoot,'engine-manifest.json')):null;
  const actualImage=(await docker('inspect','--format',layout.packaged?'{{.Image}}':'{{.Config.Image}}',container)).toString().trim();
  if(acceptedImages?![acceptedImages.imageId,...acceptedImages.legacyImageIds].includes(actualImage):actualImage!==image)throw Error('Unknown image; refusing native engine changes');
  if((await docker('exec',container,'dpkg-query','-W','-f=${Version}','onlyoffice-documentserver')).toString().trim()!=='10.0.0-169')throw Error('Unknown engine version');
  let initialOriginals;
  if(!await optional(join(directory,'originals.json'))&&mode!=='verify'&&mode!=='sync'){
    const old=await stateAt(join(directory,'state.json'));initialOriginals={};
    for(const name of assets){
      if(name.endsWith('.bin')||name.endsWith('.cache')){
        if(old?.enabled)throw Error('Original native bytecode backup is missing');
        initialOriginals[name]=await readRemote(base+name);
        if(name.endsWith('.bin')&&initialOriginals[name]===null&&old?.enabled)throw Error('Original native bytecode backup is missing');
      }else initialOriginals[name]=await optional(join(directory,name+'.original'))||await readRemote(base+name);
    }
  }
  const source=mode==='enable'?Object.fromEntries(await Promise.all(Object.keys(stockHashes).map(async name=>[name,await readFile(join(layout.engineAssetsRoot,layout.packaged?'contextual':'',name))]))):undefined;
  const result=await installEngine({directory,mode,source,initialOriginals,stockHashes,readAsset:name=>readRemote(base+name),readIdentities:names=>readRemoteIdentities({paths:Object.fromEntries(names.map(name=>[name,base+name])),container}),putAsset,removeAsset:name=>docker('exec',container,'rm','-f',base+name),flush,ensureIdle});
  console.log(JSON.stringify(result));
}finally{await rm(join(directory,'staging'),{force:true});await rm(lock,{force:true});}
