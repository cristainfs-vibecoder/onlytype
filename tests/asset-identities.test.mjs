import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {gzipSync} from 'node:zlib';
const {readRemoteIdentities}=await import('../extensions/contextual-indent/asset-identities.mjs').catch(()=>({}));
const run=promisify(execFile);

test('remote identity checks return only hashes and handle gzip and missing assets',async t=>{
 assert.equal(typeof readRemoteIdentities,'function');
 const root=await mkdtemp(join(tmpdir(),'onlyoffice-identity-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const commands=join(root,'bin');await mkdir(commands);
 await writeFile(join(commands,'sha256sum'),'#!/bin/sh\nexec /usr/bin/shasum -a 256 "$@"\n',{mode:0o700});
 const file=join(root,'SDK with spaces.js'),zip=file+'.gz',missing=join(root,'absent');
 await writeFile(file,'abc');await writeFile(zip,gzipSync('abc'));
 const execute=async(program,args,options)=>{
  assert.equal(program,'docker');assert.deepEqual(args.slice(0,5),['--context','colima-onlyoffice','exec','synthetic-test','bash']);
  return run('/bin/bash',args.slice(5),{...options,env:{...process.env,PATH:commands+':'+process.env.PATH}});
 };
 const options={paths:{sdk:file,compressed:zip,missing},container:'synthetic-test',execute};
 assert.deepEqual(await readRemoteIdentities(options),{
  sdk:'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  compressed:'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',missing:null,
 });
 await writeFile(zip,(await readFile(zip)).subarray(0,-3));
 await assert.rejects(readRemoteIdentities(options));
});

test('a malformed or incomplete identity result cannot approve an asset',async()=>{
 assert.equal(typeof readRemoteIdentities,'function');
 for(const stdout of ['', 'not-a-hash\n', '-\n-\n']){
  await assert.rejects(readRemoteIdentities({paths:{sdk:'/fixed/sdk.js'},container:'synthetic-test',execute:async()=>({stdout})}),/Invalid asset identities/);
 }
});
