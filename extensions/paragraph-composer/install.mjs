import {readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {atomicWrite} from '../../server/files.mjs';
import {verifySources} from './profile.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const container=root==='/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE-testes/app/'?'onlyoffice-desktop-test'
 :root==='/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE/'?'onlyoffice-local':null;
if(!container)throw Error('Unsupported ONLYOFFICE installation');
const run=promisify(execFile),directory=join(root,'data/paragraph-composer'),path=join(directory,'state.json');
const docker=(...args)=>run('docker',['--context','colima-onlyoffice',...args],{timeout:30000,maxBuffer:65536});
const read=async p=>readFile(p,'utf8').then(JSON.parse).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
const previous=await read(path),operation=process.argv[2]||'status';
if(operation==='status'){console.log(JSON.stringify(previous||{ready:false,enabled:false}));process.exit(0);}
if(!['enable','sync','disable'].includes(operation))throw Error('Use enable [--test ID], sync or disable');
if(operation==='sync'&&!previous?.ready)process.exit(0);
await mkdir(directory,{recursive:true,mode:0o700});
const lock=join(root,'data/extensions-install.lock');await run('/usr/bin/shlock',['-p',String(process.pid),'-f',lock]);
try{
 if(operation==='disable'){await atomicWrite(path,JSON.stringify({...previous,ready:false,enabled:false,documents:[]}));}
 else{
  const manifest=await read(join(root,'extensions/font-features/assets/manifest.json'));
  const engine=await readFile(join(root,'extensions/paragraph-composer/engine.js'));
  const patch=await readFile(join(root,'extensions/paragraph-composer/sdkjs.patch'));
  verifySources(manifest,{engine,patch});
  const live=await docker('exec',container,'sha256sum','/var/www/onlyoffice/documentserver/sdkjs/word/sdk-all.js','/var/www/onlyoffice/documentserver/sdkjs/word/sdk-all-min.js');
  for(const n of ['sdk-all.js','sdk-all-min.js'])if(!live.stdout.includes(manifest.sdk[n]+'  /var/www/onlyoffice/documentserver/sdkjs/word/'+n))throw Error('Composer SDK is not installed');
  const names=['config.json','dialog.html','dialog.js','icon.svg'];const hash=createHash('sha256'),assets={};
  for(const name of names){const bytes=await readFile(join(root,'extensions/paragraph-composer/plugin',name));hash.update(name);hash.update(bytes);assets[name]=createHash('sha256').update(bytes).digest('hex');}
  const revision=hash.digest('hex').slice(0,16),remote='/var/www/onlyoffice/documentserver/sdkjs-plugins/paragraph-composer/'+revision;
  const version=(await docker('exec',container,'dpkg-query','-W','-f=${Version}','onlyoffice-documentserver')).stdout.trim();
  if(version!=='10.0.0-169')throw Error('Unknown engine version');
  const existing=await docker('exec',container,'sh','-ec','if [ -d "$1" ]; then sha256sum "$1"/*; else exit 44; fi','check',remote)
    .catch(e=>{if(e.code===44)return null;throw e;});
  const matches=output=>names.every(name=>output.includes(assets[name]+'  '+remote+'/'+name));
  if(existing){if(!matches(existing.stdout))throw Error('Immutable composer plugin is corrupt');}
  else{
   const staging=remote+'.staging-'+process.pid;
   try{
    await docker('exec',container,'mkdir','-p',staging);
    await docker('cp',join(root,'extensions/paragraph-composer/plugin')+'/.',container+':'+staging+'/');
    const copied=await docker('exec',container,'sh','-ec','sha256sum "$1"/*','verify',staging);
    if(!matches(copied.stdout.replaceAll(staging+'/',remote+'/')))throw Error('Composer plugin copy incomplete');
    await docker('exec',container,'chmod','-R','a+rX',staging);
    await docker('exec',container,'mv',staging,remote);
   }finally{await docker('exec',container,'rm','-rf',staging);}
  }
  const at=process.argv.indexOf('--test'),documents=operation==='sync'?(previous.documents||[]):at<0?[]:[process.argv[at+1]];
  if(documents.some(id=>!/^[a-f0-9-]{36}$/.test(id||'')))throw Error('Invalid test document');
  await atomicWrite(path,JSON.stringify({ready:true,enabled:operation==='sync'?previous.enabled:at<0,documents,revision,version}));
  console.log(JSON.stringify({ready:true,revision,version}));
 }
} catch(error) {
 await atomicWrite(path,JSON.stringify({...previous,ready:false,error:error.message}));
 throw error;
} finally {await rm(lock,{force:true});}
