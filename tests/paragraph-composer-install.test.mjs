import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifySources} from '../extensions/paragraph-composer/profile.mjs';
for (const [root,container] of [
 ['/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE-testes/app/','onlyoffice-desktop-test'],
 ['/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE/','onlyoffice-local'],
]) test('failed SDK verification withdraws plugin availability in '+container,async()=>{
 const previous={ready:true,enabled:true,documents:[],version:'10.0.0-169',revision:'1234567890abcdef'},writes=[];
 const calls=[];
 const cx={URL,process:{argv:['node','install.mjs','sync'],pid:123},console,createHash,join,fileURLToPath:()=>root,verifySources,
 readFile:async p=>{if(p.endsWith('data/paragraph-composer/state.json'))return JSON.stringify(previous);if(p.endsWith('assets/manifest.json'))return JSON.stringify({version:'10.0.0-169',sdk:{'sdk-all.js':'expected','sdk-all-min.js':'expected'},sourceHashes:Object.fromEntries(['engine.js','sdkjs.patch'].map(n=>['../paragraph-composer/'+n,createHash('sha256').update(fs.readFileSync('extensions/paragraph-composer/'+n)).digest('hex')]))});assert.ok(p.startsWith(root));return fs.readFileSync(p.replace(root,process.cwd()+'/'));},mkdir:async()=>{},rm:async()=>{},atomicWrite:async(p,s)=>writes.push(JSON.parse(s)),execFile:null,
 promisify:()=>async(command,args)=>{calls.push({command,args});return command==='/usr/bin/shlock'?{}:{stdout:'unrecognized-installed-sdk'};}};
 const src=fs.readFileSync('extensions/paragraph-composer/install.mjs','utf8').replace(/^import .*;\n/gm,'').replaceAll('import.meta.url',JSON.stringify('file://'+process.cwd()+'/extensions/paragraph-composer/install.mjs'));
 await assert.rejects(vm.runInNewContext('(async()=>{'+src+'})()',cx),/SDK is not installed/);
 assert.equal(writes.length,1);assert.equal(writes[0].ready,false);assert.equal(writes[0].enabled,true);
 assert.equal(calls.find(c=>c.command==='docker').args[3],container);
});

test('composer installation rejects an unknown checkout before reading or writing state',async()=>{
 const cx={URL,process:{argv:['node','install.mjs','enable']},fileURLToPath:()=>'/tmp/unrelated/',console};
 const src=fs.readFileSync('extensions/paragraph-composer/install.mjs','utf8').replace(/^import .*;\n/gm,'').replaceAll('import.meta.url',JSON.stringify('file:///tmp/unrelated/extensions/paragraph-composer/install.mjs'));
 await assert.rejects(vm.runInNewContext('(async()=>{'+src+'})()',cx),/Unsupported ONLYOFFICE installation/);
});
