import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, rm, access, realpath, readFile, mkdir, writeFile, symlink } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { bundleMcp } from '../packaging/macos/desktop/mcp-bundle.mjs';
import { assertPortablePayload } from '../packaging/macos/desktop/portable-payload.mjs';

const repo=fileURLToPath(new URL('../',import.meta.url));
test('bundled desktop MCP initializes without node_modules, directly and through startMcp',async t=>{
 const root=await mkdtemp(join(await realpath(tmpdir()),'desktop-mcp-bundle-')),code=join(root,'code'),server=join(code,'tools/onlyoffice-mcp/server.mjs');
 t.after(()=>rm(root,{recursive:true,force:true}));
 for(const name of ['server','shared'])await cp(join(repo,name),join(code,name),{recursive:true});
 await bundleMcp(repo,server,JSON.parse(await readFile(join(repo,'desktop/node-runtime.json'))));
 for(const name of ['@modelcontextprotocol/server','@modelcontextprotocol/core','zod']){
  const source=join(repo,'tools/onlyoffice-mcp/node_modules',name),{version}=JSON.parse(await readFile(join(source,'package.json')));
  assert.deepEqual(await readFile(join(dirname(server),'licenses',name.replaceAll('@','-').replaceAll('/','-')+'-'+version+'-LICENSE.txt')),await readFile(join(source,'LICENSE')));
 }
 await assertPortablePayload([root]);
 for(let path=dirname(server);;path=dirname(path)){
  await assert.rejects(access(join(path,'node_modules')),{code:'ENOENT'});
  if(dirname(path)===path)break;
 }
 for(const args of [[server],['--input-type=module','--eval',`const {startMcp}=await import(${JSON.stringify(pathToFileURL(server).href)});await startMcp();`]]){
  const child=spawn(process.execPath,args,{cwd:root,env:{...process.env,NODE_PATH:'',NODE_OPTIONS:'',ONLYOFFICE_FLAVOR:'test',ONLYOFFICE_URL:'http://127.0.0.1:4351',ONLYOFFICE_DATA:join(root,'data'),ONLYOFFICE_CACHE:join(root,'cache')},stdio:['pipe','pipe','pipe'],timeout:10000});
  const closed=new Promise(resolve=>child.once('close',resolve));
  const lines=createInterface({input:child.stdout});let stderr='';child.stderr.on('data',bytes=>{stderr+=bytes;});
  try {
   const response=new Promise((resolve,reject)=>{
    child.once('error',reject);child.stdin.on('error',reject);
    child.once('close',(code,signal)=>reject(Error(`MCP exited (${code??signal}): ${stderr}`)));
    lines.on('line',line=>{try{const value=JSON.parse(line);if(value.id===1)resolve(value);}catch(error){reject(error);}});
   });
   child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'desktop-bundle-test',version:'1.0.0'}}})+'\n');
   const value=await response;assert.equal(value.error,undefined);assert.equal(value.result.serverInfo.name,'onlyoffice-local');
  } finally {lines.close();child.kill();await closed;}
 }
});

test('MCP bundling fails clearly for missing tooling, dependencies and licenses, and copies notices',async t=>{
 const root=await mkdtemp(join(await realpath(tmpdir()),'desktop-mcp-build-')),server=join(root,'payload/code/tools/onlyoffice-mcp/server.mjs'),pin={version:'26.0.0'};
 t.after(()=>rm(root,{recursive:true,force:true}));
 await assert.rejects(bundleMcp(root,server,pin),/MCP bundler unavailable.*npm ci.*tools\/onlyoffice-mcp.*extensions\/style-editor\/ui/);
 const modules=join(root,'extensions/style-editor/ui/node_modules'),tools=join(root,'tools/onlyoffice-mcp');
 await mkdir(modules,{recursive:true});await symlink(join(repo,'extensions/style-editor/ui/node_modules/esbuild'),join(modules,'esbuild'));
 await mkdir(tools,{recursive:true});await writeFile(join(tools,'server.mjs'),"import 'fixture-package';\n");
 await assert.rejects(bundleMcp(root,server,pin),/MCP bundle failed:[\s\S]*npm ci.*tools\/onlyoffice-mcp.*extensions\/style-editor\/ui/);
 const dependency=join(tools,'node_modules/fixture-package');await mkdir(dependency,{recursive:true});
 await writeFile(join(dependency,'package.json'),JSON.stringify({name:'fixture-package',version:'1.0.0',main:'index.js'}));await writeFile(join(dependency,'index.js'),'console.log("fixture");');
 await writeFile(join(dependency,'NOTICE'),'Fictitious notice.');
 await assert.rejects(bundleMcp(root,server,pin),/no license file: fixture-package/);
 await writeFile(join(dependency,'LICENSE'),'Fictitious license.');await bundleMcp(root,server,pin);
 for(const name of ['LICENSE','NOTICE'])assert.deepEqual(await readFile(join(dirname(server),'licenses','fixture-package-1.0.0-'+name+'.txt')),await readFile(join(dependency,name)));
});
