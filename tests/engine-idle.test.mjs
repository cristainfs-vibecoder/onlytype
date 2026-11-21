import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import vm from 'node:vm';

for(const file of ['contextual-indent','font-features']) test(`${file} installer rejects a mounting editor even with zero reported users`,async()=>{
  const text=await readFile(new URL(`../extensions/${file}/install.mjs`,import.meta.url),'utf8');
  const start=text.indexOf('async function ensureIdle()');
  const end=text.indexOf('async function flush(',start);
  assert.ok(start>=0&&end>start);
  for(const testInstance of [false,true]) for(const session of [{closed:false,version:0},{closed:false,activeEditors:0,version:0},{closed:true,activeEditors:1,version:0},{closed:true,activeEditors:0,version:1,committed:0}]) {
    const context={root:'/test',layout:{dataRoot:'/test/data',bridgePort:testInstance?4351:4319},testInstance,join,run:async()=>({stdout:''}),readdir:async()=>[{isDirectory:()=>true,name:'00000000-0000-0000-0000-000000000000'}],stateAt:async()=>session,json:async()=>session};
    await assert.rejects(vm.runInNewContext(text.slice(start,end)+'\nensureIdle()',context),/Close|Preserve/);
  }
  await vm.runInNewContext(text.slice(start,end)+'\nensureIdle()',{root:'/test',layout:{dataRoot:'/test/data',bridgePort:4319},testInstance:false,join,run:async()=>({stdout:''}),readdir:async()=>[{isDirectory:()=>true,name:'00000000-0000-0000-0000-000000000000'}],stateAt:async()=>({closed:true,activeEditors:0,version:1,committed:1}),json:async()=>({closed:true,activeEditors:0,version:1,committed:1})});
});
