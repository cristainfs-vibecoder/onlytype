import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, lstat, symlink, cp, rm, realpath, link } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { agentLayer } from '../desktop/agent-layer.mjs';
import { installPaths, restoreTransaction } from '../desktop/installer.mjs';
import { userInstall } from '../desktop/installer-user.mjs';
import { fileURLToPath } from 'node:url';
const run=promisify(execFile);
async function fixture(t){const root=await mkdtemp(join(await realpath(tmpdir()),'installer-security-'));t.after(()=>rm(root,{recursive:true,force:true}));return root;}
test('agent directory symlink is refused without changing target ownership, mode or contents',async t=>{
 const root=await fixture(t),data=join(root,'Users/test/data'),target=join(root,'usr/local/bin');
 await mkdir(data,{recursive:true});await mkdir(target,{recursive:true});await writeFile(join(target,'keep'),'untouched');await symlink(target,join(data,'agent'));
 const before=await lstat(target);
 await assert.rejects(agentLayer({data,origin:'http://127.0.0.1:47617'}),/symlink/i);
 const after=await lstat(target);assert.equal(after.uid,before.uid);assert.equal(after.gid,before.gid);assert.equal(after.mode,before.mode);
 assert.equal(await readFile(join(target,'keep'),'utf8'),'untouched');await assert.rejects(readFile(join(target,'desktop-secret.json')),{code:'ENOENT'});
});
test('secret symlink is refused before reading or chmod of its target',async t=>{
 const root=await fixture(t),data=join(root,'Users/test/data'),target=join(root,'master.passwd');
 await mkdir(join(data,'agent'),{recursive:true});await writeFile(target,JSON.stringify({secret:'a'.repeat(64)}),{mode:0o640});await symlink(target,join(data,'agent/desktop-secret.json'));
 const before=await lstat(target),bytes=await readFile(target);
 await assert.rejects(agentLayer({data,origin:'http://127.0.0.1:47617'}),/symlink|ELOOP/i);
 assert.deepEqual(await readFile(target),bytes);assert.equal((await lstat(target)).mode,before.mode);
});
test('root transaction refuses legacy user-side file entries before any restoration',async t=>{
 const root=await fixture(t),p=installPaths(root),target=join(root,'master.passwd'),user=join(root,'Users/test/agent');
 await mkdir(p.data,{recursive:true});await mkdir(user,{recursive:true});await writeFile(target,'root-only',{mode:0o640});await symlink(target,join(user,'desktop-secret.json'));
 await writeFile(p.transaction,JSON.stringify({hadApp:true,hadPayload:true,hadBackup:true,sideFiles:[{path:join(user,'desktop-secret.json'),bytes:Buffer.from('root-only').toString('base64'),mode:0o777,uid:process.getuid(),gid:process.getgid()}]}));
 await assert.rejects(restoreTransaction(p),/root.*transaction|system.*file/i);
 assert.equal((await lstat(join(user,'desktop-secret.json'))).isSymbolicLink(),true);assert.equal(await readFile(target,'utf8'),'root-only');assert.equal((await lstat(target)).mode&0o777,0o640);
});
test('pkg preinstall refuses a symlinked bundled interpreter without executing its target',async t=>{
 const root=await fixture(t),scripts=join(root,'scripts'),marker=join(root,'executed'),target=join(root,'user-node');
 await cp(new URL('../packaging/macos/desktop/scripts/',import.meta.url),scripts,{recursive:true});await mkdir(join(scripts,'runtime'),{recursive:true});
 await writeFile(target,'#!/bin/sh\ntouch "'+marker+'"\n',{mode:0o755});await symlink(target,join(scripts,'runtime/node'));
 await assert.rejects(run(join(scripts,'preinstall'),[],{env:{...process.env,DESTROOT:join(root,'dest')}}),/runtime|symlink|interpreter/i);
 await assert.rejects(readFile(marker),{code:'ENOENT'});
});
test('root interpreter guard rejects user ownership, writable ancestors and links; accepts a protected system path',async t=>{
 const root=await fixture(t),node=join(root,'user-node'),alias=join(root,'alias'),directory=join(root,'linked-bin');await writeFile(node,'#!/bin/sh\nexit 0\n',{mode:0o755});await symlink('/usr/bin/true',alias);await symlink('/usr/bin',directory);
 const helper=fileURLToPath(new URL('../packaging/macos/desktop/scripts/check-node.sh',import.meta.url));
 const check=path=>run('/bin/sh',['-c','. "$1"; root_node_path "$2"','check',helper,path]);
 await check('/usr/bin/true');
 // Installer extracts package scripts under the root-owned sticky /private/tmp.
 await check('/private/tmp');
 for(const path of [node,alias,join(directory,'true')])await assert.rejects(check(path),/runtime.*refused/i);
});
test('both pkg scripts refuse a substituted regular interpreter by hash before execution',async t=>{
 const root=await fixture(t),scripts=join(root,'scripts'),marker=join(root,'executed');await cp(new URL('../packaging/macos/desktop/scripts/',import.meta.url),scripts,{recursive:true});await mkdir(join(scripts,'runtime'));
 await writeFile(join(scripts,'runtime/node'),'#!/bin/sh\ntouch "'+marker+'"\n',{mode:0o755});
 for(const name of ['preinstall','postinstall'])await assert.rejects(run(join(scripts,name),[],{env:{...process.env,DESTROOT:join(root,'dest')}}),/runtime.*refused/i);
 await assert.rejects(readFile(marker),{code:'ENOENT'});
});
test('a hardlinked secret is refused without chmod of the other name',async t=>{
 const root=await fixture(t),data=join(root,'Users/test/data'),target=join(root,'private');await mkdir(join(data,'agent'),{recursive:true});await writeFile(target,JSON.stringify({secret:'a'.repeat(64)}),{mode:0o640});await link(target,join(data,'agent/desktop-secret.json'));
 await assert.rejects(agentLayer({data,origin:'http://127.0.0.1:47617'}),/regular file/);assert.equal((await lstat(target)).mode&0o777,0o640);
});
test('user-only preparation and rollback preserve existing secret and preference bytes and modes',async t=>{
 const root=await fixture(t),home=join(root,'Users/test'),data=join(home,'Library/Application Support/ONLYOFFICE Camada'),secret=join(data,'agent/desktop-secret.json'),plist=join(home,'Library/Preferences/asc.onlyoffice.ONLYOFFICE.plist');
 await mkdir(join(data,'agent'),{recursive:true});await mkdir(join(home,'Library/Preferences'),{recursive:true});
 const bytes=JSON.stringify({secret:'b'.repeat(64)}),preferences='<?xml version="1.0"?><plist version="1.0"><dict><key>Keep</key><string>ours</string></dict></plist>';
 await writeFile(secret,bytes,{mode:0o640});await writeFile(plist,preferences,{mode:0o644});
 const config={home,uid:process.getuid(),fake:true};assert.equal((await userInstall({...config,action:'prepare'})).secret,'b'.repeat(64));
 await userInstall({...config,action:'preferences'},{preferences:async path=>{assert.equal(path,plist);await writeFile(path,'changed fixture preferences');}});
 assert.equal(await readFile(plist,'utf8'),'changed fixture preferences');await userInstall({...config,action:'rollback'});
 assert.equal(await readFile(secret,'utf8'),bytes);assert.equal(await readFile(plist,'utf8'),preferences);assert.equal((await lstat(secret)).mode&0o777,0o640);assert.equal((await lstat(plist)).mode&0o777,0o644);
 await assert.rejects(readFile(join(data,'installer-user.json')),{code:'ENOENT'});
});
for(const targetName of ['agent','secret','plist','journal'])test('user step refuses planted '+targetName+' symlink before writing a journal',async t=>{
 const root=await fixture(t),home=join(root,'Users/test'),data=join(home,'Library/Application Support/ONLYOFFICE Camada'),outside=join(root,'outside');await mkdir(data,{recursive:true});await mkdir(join(home,'Library/Preferences'),{recursive:true});await mkdir(outside);const target=join(outside,'private');await writeFile(target,'private',{mode:0o640});
 if(targetName==='agent')await symlink(outside,join(data,'agent'));else{
  await mkdir(join(data,'agent'));const path=targetName==='secret'?join(data,'agent/desktop-secret.json'):targetName==='plist'?join(home,'Library/Preferences/asc.onlyoffice.ONLYOFFICE.plist'):join(data,'installer-user.json');await symlink(target,path);
 }
 await assert.rejects(userInstall({home,uid:process.getuid(),fake:true,action:'prepare'}),/symlink/i);assert.equal(await readFile(target,'utf8'),'private');assert.equal((await lstat(target)).mode&0o777,0o640);
 if(targetName!=='journal')await assert.rejects(readFile(join(data,'installer-user.json')),{code:'ENOENT'});
});
