import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { prepareEngine } from '../scripts/prepare-engine.mjs';
import { resolvePaths } from '../server/paths.mjs';
import { sha256 } from '../scripts/release-manifest.mjs';
async function fixture(t){const root=await mkdtemp(join(tmpdir(),'onlyoffice-engine-'));t.after(()=>rm(root,{recursive:true,force:true}));await mkdir(join(root,'engine'));await writeFile(join(root,'engine/engine.tar.gz'),'fixture');return {layout:resolvePaths({codeRoot:root,flavor:'test',engineAssetsRoot:join(root,'engine')}),manifest:{imageId:'sha256:'+ 'a'.repeat(64),archive:'engine.tar.gz',archiveSha256:await sha256(join(root,'engine/engine.tar.gz')),engineVersion:'10.0.0-169',legacyImageIds:[]},architecture:'arm64',nodeVersion:'26.7.0'};}
const mounts=(prefix)=>[['data','/var/www/onlyoffice/Data'],['lib','/var/lib/onlyoffice'],['db','/var/lib/postgresql'],['logs','/var/log/onlyoffice']].map(([suffix,Destination])=>({Type:'volume',Name:prefix+'-'+suffix,Destination,RW:true}));
const contextResult=(host=`unix://${homedir()}/.colima/onlyoffice/docker.sock`)=>({stdout:JSON.stringify([{Name:'colima-onlyoffice',Endpoints:{docker:{Host:host}}}])});
function executor({missing='',foreignContext=false,enginePortOccupied=false,image='sha256:'+'a'.repeat(64),occupied=false}={}){const mutations=[];return {mutations,execute:async(command,args)=>{if(command===missing)throw Error('missing prerequisite');if(command.endsWith('lsof')){if(occupied||(enginePortOccupied&&args.includes('-iTCP:8102')))return {stdout:'123\n'};throw Object.assign(Error(),{code:1});}if(command==='docker'){
 if(args[0]==='context')return contextResult(foreignContext?'tcp://foreign.example:2375':undefined);
 if(args.includes('info'))return {stdout:'aarch64'};
 if(args.includes('volume')&&args.includes('inspect'))throw Object.assign(Error(),{code:1,stderr:'No such volume'});
 if(args.includes('dpkg-query'))return {stdout:'10.0.0-169'};
 if(args.includes('container')&&args.includes('inspect'))throw Object.assign(Error('No such container'),{code:1,stderr:'No such container'});
 if(args.includes('image')&&args.includes('inspect')){
  if (!image && !mutations.some(call => call.includes('load'))) throw Object.assign(Error(),{code:1,stderr:'No such image'});
  return {stdout:JSON.stringify([{Id:image || 'sha256:'+'a'.repeat(64),Architecture:'arm64'}])};
 }
 if(args.includes('ps'))return {stdout:''};
 if(args.includes('run')||args.includes('load')||args.includes('start')||args.includes('volume'))mutations.push(args);
 return {stdout:'true'};
 }if(command===process.execPath && args.some(a=>a.endsWith('install.mjs')))return {stdout:'{"verified":true}'};return {stdout:'version 1'};}};}
test('missing prerequisite, wrong image and occupied port refuse before mutation',async t=>{for(const settings of [{missing:'colima'},{image:'sha256:'+'b'.repeat(64)},{occupied:true}]){const o=await fixture(t),e=executor(settings);await assert.rejects(prepareEngine({...o,...e}));assert.equal(e.mutations.length,0);}});
test('unsupported runtime and damaged offline archive refuse before Docker mutation',async t=>{const o=await fixture(t),e=executor({image:null});await assert.rejects(prepareEngine({...o,...e,nodeVersion:'20.0.0'}),/Node/);await writeFile(join(o.layout.engineAssetsRoot,'engine.tar.gz'),'corrupt');await assert.rejects(prepareEngine({...o,...e}),/hash/i);assert.equal(e.mutations.length,0);});
test('first installation imports the offline archive when the pinned image is absent', async t => {
 const options = await fixture(t), engine = executor({ image: null });
 assert.equal((await prepareEngine({ ...options, ...engine })).ready, true);
 assert.deepEqual(engine.mutations.map(args => args[2]), ['load', 'run']);
});
test('preparation verifies and reuses the selected existing engine without duplicate services or secrets',async t=>{
 const o=await fixture(t);await mkdir(o.layout.dataRoot,{recursive:true});await writeFile(join(o.layout.dataRoot,'.env'),'JWT_SECRET=fixture\n');
 const calls=[];const existing={Image:o.manifest.imageId,State:{Running:true},Config:{Env:['JWT_SECRET=fixture']},HostConfig:{PortBindings:{'80/tcp':[{HostIp:'127.0.0.1',HostPort:'8102'}]}},Mounts:mounts('onlyoffice-desktop-test')};
 const execute=async(command,args)=>{calls.push([command,...args]);if(command==='docker'&&args[0]==='context')return contextResult();if(command==='docker'&&args.includes('info'))return {stdout:'aarch64'};if(command==='docker'&&args.includes('inspect'))return {stdout:JSON.stringify([existing])};if(args.includes('dpkg-query'))return {stdout:'10.0.0-169'};if(args.includes('curl'))return {stdout:'true'};if(command===process.execPath)return {stdout:'{"verified":true}'};return {stdout:''};};
 assert.equal((await prepareEngine({...o,execute})).reused,true);assert.equal((await prepareEngine({...o,execute})).ready,true);
 await rm(join(o.layout.engineAssetsRoot, o.manifest.archive));
 assert.equal((await prepareEngine({...o,execute})).ready,true);
 assert.equal(calls.filter(c=>c.includes('run')||c.includes('load')||c.includes('start')).length,0);
 assert.equal(calls.filter(c=>c[0]===process.execPath&&c.includes('verify')).length,9);
 calls.length = 0;
 await prepareEngine({...o,execute});
 assert.deepEqual(calls.filter(c=>c[0]===process.execPath&&c.includes('verify')).map(c=>c[1].split('/extensions/')[1]),['font-features/install.mjs','contextual-indent/install.mjs','notes/install.mjs']);
});
test('interrupted overlay preparation resumes at the failed step and keeps the generated credential',async t=>{
 const o=await fixture(t);let existing=null,failed=false;const calls=[];
 const execute=async(command,args)=>{calls.push([command,...args]);if(command==='docker'){
  if(args[0]==='context')return contextResult();
  if(args.includes('info'))return {stdout:'aarch64'};
  if(args.includes('container')&&args.includes('inspect')){if(existing)return {stdout:JSON.stringify([existing])};throw Object.assign(Error(),{code:1,stderr:'No such container'});}
  if(args.includes('image')&&args.includes('inspect'))return {stdout:JSON.stringify([{Id:o.manifest.imageId,Architecture:'arm64'}])};
  if(args.includes('volume')&&args.includes('inspect'))throw Object.assign(Error(),{code:1,stderr:'No such volume'});
  if(args.includes('run')){const {readFile}=await import('node:fs/promises');const jwt=(await readFile(join(o.layout.dataRoot,'.env'),'utf8')).trim();existing={Image:o.manifest.imageId,State:{Running:true},Config:{Env:[jwt],Labels:{'local.onlyoffice.installer':'personal'}},HostConfig:{PortBindings:{'80/tcp':[{HostIp:'127.0.0.1',HostPort:'8102'}]}},Mounts:mounts('onlyoffice-desktop-test')};}
  if(args.includes('dpkg-query'))return {stdout:'10.0.0-169'};return {stdout:args.includes('curl')?'true':''};
 }if(command.endsWith('lsof'))throw Object.assign(Error(),{code:1});if(command===process.execPath&&args[0].endsWith('extensions/notes/install.mjs')&&args[1]==='enable'&&!failed){failed=true;throw Error('interrupted overlay');}return {stdout:'{"verified":true}'};};
 await assert.rejects(prepareEngine({...o,execute}),/interrupted overlay/);
 const {readFile}=await import('node:fs/promises');const secret=await readFile(join(o.layout.dataRoot,'.env'),'utf8');
 assert.equal((await prepareEngine({...o,execute})).ready,true);
 assert.equal(calls.filter(c=>c[0]===process.execPath&&c.includes('verify')).length,3);
 assert.equal(await readFile(join(o.layout.dataRoot,'.env'),'utf8'),secret);
 assert.equal(calls.filter(c=>c.includes('run')).length,1);
 assert.equal(calls.filter(c=>c[0]===process.execPath&&c[1].endsWith('extensions/contextual-indent/install.mjs')&&c.includes('enable')).length,1);
 assert.equal(calls.filter(c=>c[0]===process.execPath&&c[1].endsWith('extensions/notes/install.mjs')&&c.includes('enable')).length,2);
});

test('foreign Docker endpoint is refused before any image or container mutation',async t=>{const o=await fixture(t),e=executor({foreignContext:true});await assert.rejects(prepareEngine({...o,...e}),/context|endpoint/i);assert.equal(e.mutations.length,0);});
test('occupied engine port is refused before generating credentials or resources',async t=>{const o=await fixture(t),e=executor({enginePortOccupied:true});await assert.rejects(prepareEngine({...o,...e}),/port|porta/i);assert.equal(e.mutations.length,0);const {readFile}=await import('node:fs/promises');await assert.rejects(readFile(join(o.layout.dataRoot,'.env')),{code:'ENOENT'});});

test('known production engine reuses the original onlyoffice volume names',async t=>{
 const o=await fixture(t);o.layout=resolvePaths({codeRoot:join(o.layout.codeRoot,'OnlyOffice.app/Contents/Resources/app'),flavor:'production',dataRoot:o.layout.dataRoot,engineAssetsRoot:o.layout.engineAssetsRoot});await mkdir(o.layout.dataRoot,{recursive:true});await writeFile(join(o.layout.dataRoot,'.env'),'JWT_SECRET=fixture\n');
 const existing={Image:o.manifest.imageId,State:{Running:true},Config:{Env:['JWT_SECRET=fixture']},HostConfig:{PortBindings:{'80/tcp':[{HostIp:'127.0.0.1',HostPort:'80'}]}},Mounts:mounts('onlyoffice')};
 const execute=async(command,args)=>{if(command==='docker'&&args[0]==='context')return contextResult();if(command==='docker'&&args.includes('info'))return {stdout:'aarch64'};if(command==='docker'&&args.includes('inspect'))return {stdout:JSON.stringify([existing])};if(args.includes('dpkg-query'))return {stdout:'10.0.0-169'};if(args.includes('curl'))return {stdout:'true'};if(command===process.execPath)return {stdout:'{"verified":true}'};return {stdout:''};};
 assert.equal((await prepareEngine({...o,execute})).ready,true);
 existing.Mounts[0].Destination='/foreign';await assert.rejects(prepareEngine({...o,execute}),/storage|volume|mount/i);
});
