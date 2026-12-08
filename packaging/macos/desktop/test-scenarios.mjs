import { nodeScript } from './node-runtime.mjs';
// Run only extracted pkg scripts, without sudo, against disposable fake roots.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, mkdtemp, writeFile, readFile, lstat, symlink, rename, cp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { inventory, installPaths } from '../../../desktop/installer.mjs';
import { digest } from '../../../desktop/files.mjs';
const run=promisify(execFile),build=resolve(process.argv[2]),pkg=join(build,'pkg/ONLYOFFICE-Camada-10.0.0-564-stage6.pkg');
if(process.getuid()===0)throw Error('These scenarios must run without root privileges');
const work=await mkdtemp(join(build,'stage6/round2-scenarios-')),expanded=join(work,'expanded'),results=[];
const record=name=>{results.push({name,passed:true});console.log(JSON.stringify(results.at(-1)));};
const env=root=>({...process.env,DESTROOT:root,ONLYOFFICE_DMG:join(build,'official/ONLYOFFICE-arm.dmg')});
await run('/usr/sbin/pkgutil',['--expand-full',pkg,expanded],{timeout:120000,maxBuffer:65536});
const scripts=join(expanded,'Scripts'),official=join(build,'official/ONLYOFFICE.app');
const script=(name,root,extra={})=>run(join(scripts,name),[],{env:{...env(root),...extra},timeout:240000,maxBuffer:65536});
const cloneOfficial=async root=>{await mkdir(join(root,'Applications'),{recursive:true});await run('/bin/cp',['-cR',official,installPaths(root).app]);};
const root=join(work,'official'),p=installPaths(root);await cloneOfficial(root);const before=await inventory(p.app);
const packaged=join(work,'payload');await run('/usr/bin/tar',['-xzf',join(scripts,'payload.tar.gz'),'-C',work],{timeout:120000,maxBuffer:65536});
const interruption=`import {install} from ${JSON.stringify(new URL('file://'+join(packaged,'code/desktop/installer.mjs')).href)};await install({root:process.env.DESTROOT,payload:${JSON.stringify(packaged)},checkpoint:async point=>{if(point==='after-move')throw Error('Injected interruption');}});`;
await assert.rejects(run(join(scripts,'runtime/node'),['--input-type=module','-e',interruption],{env:env(root),timeout:240000,maxBuffer:65536}),/Injected interruption/);assert.deepEqual(await inventory(p.app),before);
await assert.rejects(readFile(join(root,'Users/test/Library/Application Support/ONLYOFFICE Camada/agent/desktop-secret.json')),{code:'ENOENT'});
record('interrupted apply restores exact app and user files');
await script('preinstall',root);await script('postinstall',root);record('already-official app');
await script('postinstall',root);record('already-applied idempotent');
await run(p.command,['verificar'],{env:env(root),timeout:180000,maxBuffer:65536});record('installed command verifies');
await run(p.command,['restaurar'],{env:env(root),timeout:180000,maxBuffer:65536});assert.deepEqual(await inventory(p.app),before);record('restaurar exact official bytes');
await script('postinstall',root);
const replacement=join(work,'replacement-payload');await run('/bin/cp',['-cR',packaged,replacement]);
const readme=await readFile(join(replacement,'code/README.md'),'utf8').catch(e=>{if(e.code!=='ENOENT')throw e;return null;}),changed=readme===null?'code/upgrade-marker.txt':'code/README.md',changedBytes=(readme??'')+'\n<!-- installer replacement scenario -->\n';await writeFile(join(replacement,changed),changedBytes);
const replacementHashes=JSON.parse(await readFile(join(replacement,'payload-hashes.json'),'utf8'));replacementHashes[changed]=digest(Buffer.from(changedBytes));await writeFile(join(replacement,'payload-hashes.json'),JSON.stringify(replacementHashes));
const replaceLayer=`import {install} from ${JSON.stringify(new URL('file://'+join(packaged,'code/desktop/installer.mjs')).href)};await install({root:process.env.DESTROOT,payload:${JSON.stringify(replacement)}});`;
await run(join(scripts,'runtime/node'),['--input-type=module','-e',replaceLayer],{env:env(root),timeout:240000,maxBuffer:65536});await run(p.command,['verificar'],{env:env(root),timeout:180000,maxBuffer:65536});assert.equal(await readFile(join(p.payload,changed),'utf8'),changedBytes);
await run(p.command,['restaurar'],{env:env(root),timeout:180000,maxBuffer:65536});assert.deepEqual(await inventory(p.app),before);record('different payload replaces applied layer without restaurar');
const old=join(work,'old');await mkdir(join(old,'Applications/ONLYOFFICE.app/Contents'),{recursive:true});await writeFile(join(old,'Applications/ONLYOFFICE.app/Contents/Info.plist'),'<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>local.onlyoffice.desktop</string><key>CFBundleShortVersionString</key><string>old</string><key>CFBundleVersion</key><string>old</string></dict></plist>');const oldBefore=await inventory(old);
for(const name of ['preinstall','postinstall']){await assert.rejects(script(name,old),/Migration required/);assert.deepEqual(await inventory(old),oldBefore);}record('old app refuses both scripts without writes');
const fresh=join(work,'fresh');await script('preinstall',fresh);await script('postinstall',fresh);record('fresh install with local hash-pinned official DMG');
for(const attack of ['agent','secret','plist','journal','data']){
 const attackRoot=join(work,'attack-'+attack);await cloneOfficial(attackRoot);
 const home=join(attackRoot,'Users/test'),data=join(home,'Library/Application Support/ONLYOFFICE Camada'),target=join(attackRoot,'protected'),file=join(target,'master.passwd');
 await mkdir(data,{recursive:true});await mkdir(join(home,'Library/Preferences'),{recursive:true});await mkdir(target);await writeFile(file,JSON.stringify({secret:'c'.repeat(64)}),{mode:0o640});
 if(attack==='data'){await rm(data,{recursive:true});await symlink(target,data);}
 else if(attack==='agent')await symlink(target,join(data,'agent'));
 else{await mkdir(join(data,'agent'));await symlink(file,attack==='secret'?join(data,'agent/desktop-secret.json'):attack==='plist'?join(home,'Library/Preferences/asc.onlyoffice.ONLYOFFICE.plist'):join(data,'installer-user.json'));}
 const meta=await lstat(file),directory=await lstat(target),bytes=await readFile(file),targetBefore=await inventory(target);
 await assert.rejects(script('postinstall',attackRoot),/symlink/i);
 assert.deepEqual(await readFile(file),bytes);assert.deepEqual(await inventory(target),targetBefore);
 for(const [path,prior]of [[file,meta],[target,directory]]){const after=await lstat(path);for(const key of ['uid','gid','mode','ino'])assert.equal(after[key],prior[key]);}
 assert.deepEqual(await inventory(installPaths(attackRoot).app),before);await assert.rejects(readFile(installPaths(attackRoot).transaction),{code:'ENOENT'});record(attack+' symlink refused; target bytes, ownership and mode unchanged');
}
const evilScripts=join(work,'evil-scripts'),marker=join(work,'executed'),evil=join(work,'user-node');await mkdir(join(evilScripts,'runtime'),{recursive:true});
for(const name of ['preinstall','postinstall','check-node.sh'])await cp(join(scripts,name),join(evilScripts,name));
await writeFile(evil,'#!/bin/sh\ntouch "'+marker+'"\n',{mode:0o755});await symlink(evil,join(evilScripts,'runtime/node'));
for(const name of ['preinstall','postinstall'])await assert.rejects(run(join(evilScripts,name),[],{env:env(join(work,'evil-root'))}),/runtime.*refused/i);
await assert.rejects(readFile(marker),{code:'ENOENT'});record('both pkg scripts refuse symlinked interpreter before execution');
const installedNode=join(p.payload,'runtime/node');await rename(installedNode,installedNode+'.saved');await symlink(evil,installedNode);
await assert.rejects(run(p.command,['status'],{env:env(root)}),/runtime.*refused/i);await assert.rejects(readFile(marker),{code:'ENOENT'});await rm(installedNode);await rename(installedNode+'.saved',installedNode);record('installed management wrapper refuses symlinked interpreter');
await assert.rejects(run('/bin/sh',['-c','. "$1"; root_node_path "$2"','guard',join(scripts,'check-node.sh'),installedNode]),/runtime.*refused/i);record('root interpreter guard refuses user-owned extracted runtime');
await run('/bin/sh',['-c','. "$1"; root_node_path /private/tmp','guard',join(scripts,'check-node.sh')]);record('root interpreter guard accepts the root-owned sticky /private/tmp');
const repo=fileURLToPath(new URL('../../../',import.meta.url));
for(const name of ['installer.mjs','installer-user.mjs','user-files.mjs','agent-layer.mjs','node-runtime.json'])assert.deepEqual(await readFile(join(packaged,'code/desktop',name)),await readFile(join(repo,'desktop',name)));
const nodePin=JSON.parse(await readFile(join(repo,'desktop/node-runtime.json')));
for(const name of ['preinstall','postinstall','check-node.sh'])assert.equal(await readFile(join(scripts,name),'utf8'),nodeScript(await readFile(join(repo,'packaging/macos/desktop/scripts',name),'utf8'),nodePin));
for(const path of [join(packaged,'runtime/node'),join(scripts,'runtime/node'),installedNode])assert.equal(digest(await readFile(path)),nodePin.sha256);
record('extracted and installed runtimes match pin; packaged security sources match worktree');
await writeFile(join(build,'stage6/round2-pkg-scenarios.json'),JSON.stringify({pkg,sha256:digest(await readFile(pkg)),results,work},null,2)+'\n');
console.log('Scenario workspace for cleanup: '+work);
