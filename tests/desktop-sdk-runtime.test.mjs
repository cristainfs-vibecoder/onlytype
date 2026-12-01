import { test } from 'node:test';import assert from 'node:assert/strict';
import { waitForDesktopShaper } from '../extensions/font-features/desktop-runtime.mjs';
test('desktop font readiness waits for async compilation and fails through the native loader',async()=>{
 let resolve,loaded=0,failed=0;const api={modulesCount:1,_onSuccessLoadModule(){loaded++},_onErrorLoadModule(){failed++}},fonts={initializeDesktopOpenType:()=>new Promise(r=>resolve=r)};
 const pending=waitForDesktopShaper(api,fonts);
 assert.equal(api.modulesCount,2);assert.equal(loaded,0);resolve();await pending;assert.equal(loaded,1);
 fonts.initializeDesktopOpenType=()=>Promise.reject(Error('bad WASM'));
 await waitForDesktopShaper(api,fonts);assert.equal(failed,1);assert.equal(loaded,1);
});

import { readFile, writeFile, mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
test('desktop shaper source patch rejects an unknown source',async t=>{
 const root=await mkdtemp(join(tmpdir(),'desktop-shaper-'));t.after(()=>rm(root,{recursive:true,force:true}));
 await assert.rejects(promisify(execFile)('git',['apply','--check',fileURLToPath(new URL('../extensions/font-features/desktop-shaper.patch',import.meta.url))],{cwd:root}));
});

import { runInNewContext } from 'node:vm';
test('desktop source initializes the actual WASM asynchronously through native readiness',async t=>{
 const root=await mkdtemp(join(tmpdir(),'desktop-shaper-'));t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(join(root,'common/libfont/engine'),{recursive:true});
 const patch=await readFile(new URL('../extensions/font-features/sdkjs.patch',import.meta.url),'utf8');
 const fontSource=patch.split('+++ b/common/FontFeatureShaper.js\n')[1].split('diff --git')[0].split('\n').filter(line=>line.startsWith('+')).map(line=>line.slice(1)).join('\n');
 await writeFile(join(root,'common/FontFeatureShaper.js'),fontSource+'\n');
 await writeFile(join(root,'common/libfont/engine/opentype.js'),await readFile(new URL('../extensions/font-features/assets/shaper.js',import.meta.url)));
 await promisify(execFile)('git',['apply',fileURLToPath(new URL('../extensions/font-features/desktop-shaper.patch',import.meta.url))],{cwd:root});
 let instantiations=0,loaded=0;
 const context={AscFonts:{},console,TextDecoder,TextEncoder,atob,setTimeout,clearTimeout,WebAssembly:{...WebAssembly,RuntimeError:WebAssembly.RuntimeError,Module:class {constructor(){throw Error('Synchronous WASM is forbidden');}},instantiate:async(...args)=>{instantiations++;return WebAssembly.instantiate(...args);}}};
 context.window=context;
 runInNewContext(await readFile(join(root,'common/libfont/engine/opentype.js'),'utf8')+'\n'+await readFile(join(root,'common/FontFeatureShaper.js'),'utf8'),context);
 await waitForDesktopShaper({modulesCount:0,_onSuccessLoadModule(){loaded++;},_onErrorLoadModule(){throw Error('WASM failed');}},context.AscFonts);
 assert.equal(instantiations,1);assert.equal(loaded,1);
});
