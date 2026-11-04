import { readFile, mkdir, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { nativeBundle } from '../extensions/agent-editor/build.mjs';
import { atomicWrite, readJSON } from '../server/files.mjs';
import { AGENT_GUID } from '../shared/agent-contract.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const statePath=join(root,'data/agent/plugin.json'),version='10.0.0-169';
const run=promisify(execFile),action=process.argv[2]||'status';
const state=await readJSON(statePath).catch(error=>{if(error.code!=='ENOENT')throw error;return {ready:false};});
if(action==='status')console.log(JSON.stringify(state));
else if(action==='disable')await atomicWrite(statePath,JSON.stringify({...state,ready:false}));
else if(['enable','sync'].includes(action)) {
  if(action==='sync'&&!state.ready)process.exit(0);
  const launcher=await readFile(join(root,'onlyoffice.command'),'utf8');
  const container=launcher.match(/^CONTAINER="([a-z0-9-]+)"/m)?.[1];
  if(!container)throw Error('Contêiner desta instalação não identificado.');
  const docker=(...args)=>run('docker',['--context','colima-onlyoffice',...args],{timeout:20000,maxBuffer:65536});
  const actual=(await docker('exec',container,'dpkg-query','-W','-f=${Version}','onlyoffice-documentserver')).stdout.trim();
  await mkdir(join(root,'data/agent'),{recursive:true,mode:0o700});
  if(actual!==version){await atomicWrite(statePath,JSON.stringify({...state,ready:false}));throw Error(`Automação incompatível com ${actual}; esperado ${version}.`);}
  const runtime=await nativeBundle(),plugin=await readFile(new URL('../extensions/agent-editor/plugin.js',import.meta.url),'utf8');
  const revision=createHash('sha256').update(runtime).update(plugin).digest('hex').slice(0,16);
  const directory=await mkdtemp(join(tmpdir(),'onlyoffice-agent-plugin-'));
  try {
    await writeFile(join(directory,`runtime-${revision}.js`),runtime);
    await writeFile(join(directory,`plugin-${revision}.js`),plugin);
    await writeFile(join(directory,`index-${revision}.html`),`<!doctype html><meta charset="utf-8"><script src="../v1/plugins.js"></script><script src="runtime-${revision}.js"></script><script src="plugin-${revision}.js"></script>`);
    await writeFile(join(directory,'config.json'),JSON.stringify({name:'Edição assistida local',guid:AGENT_GUID,version:'1.0.0',variations:[{description:'Edição assistida local',url:`index-${revision}.html`,isViewer:false,EditorsSupport:['word'],isVisual:false,isSystem:true,initDataType:'none',initData:'',buttons:[]}]}));
    const destination='/var/www/onlyoffice/documentserver/sdkjs-plugins/local-agent-editor';
    await docker('exec',container,'mkdir','-p',destination);
    await docker('cp',directory+'/.',`${container}:${destination}/`);
    await docker('exec',container,'chmod','-R','a+rX',destination);
    await atomicWrite(statePath,JSON.stringify({ready:true,version,revision,container}));
    console.log(JSON.stringify({ready:true,version,revision,container}));
  } finally {await rm(directory,{recursive:true,force:true});}
} else throw Error('Use enable, disable, sync ou status.');
