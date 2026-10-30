import test from 'node:test';import assert from 'node:assert/strict';import{mkdtemp,mkdir,readFile,writeFile,rm,rename}from'node:fs/promises';import{tmpdir}from'node:os';import{join}from'node:path';import{gzipSync}from'node:zlib';import{createHash}from'node:crypto';import{installEngine}from'../extensions/contextual-indent/install-core.mjs';
import{fixture,fixtureAssets as assets}from'./install-fixture.mjs';
import{execFile}from'node:child_process';import{promisify}from'node:util';import{fileURLToPath}from'node:url';
const run=promisify(execFile);
test('enable swaps both JS/gzip pairs and removes incompatible native bytecode; disable restores every original byte',async t=>{const f=await fixture(t);await installEngine({...f.options,mode:'enable'});assert.deepEqual(await f.io.readAsset('sdk-all.js'),f.options.source['sdk-all.js']);assert.equal(await f.io.readAsset('sdk-all.bin'),null);await writeFile(join(f.live,'sdk-all.cache'),'regenerated');await installEngine({...f.options,mode:'disable'});for(const n of assets)assert.deepEqual(await f.io.readAsset(n),f.stock[n]);assert.ok(f.flushed()>=2)});
test('an unknown SDK or gzip is never overwritten by enable or recovery',async t=>{const f=await fixture(t),unknown=Buffer.from('foreign SDK');await writeFile(join(f.live,'sdk-all.js'),unknown);await writeFile(join(f.live,'sdk-all.js.gz'),gzipSync(unknown));await assert.rejects(installEngine({...f.options,mode:'enable'}),/unknown|desconhecido/i);assert.deepEqual(await f.io.readAsset('sdk-all.js'),unknown)});
test('a failure after native cache changes restores previous JS, gzip, bytecode and cache',async t=>{const f=await fixture(t);let fail=true;await assert.rejects(installEngine({...f.options,mode:'enable',flush:async()=>{if(fail){fail=false;throw Error('flush failed')}}}),/flush failed/);for(const n of assets)assert.deepEqual(await f.io.readAsset(n),f.stock[n]);const s=JSON.parse(await readFile(join(f.options.directory,'state.json'),'utf8'));assert.equal(s.installing,false);assert.equal(s.enabled,false)});
test('live editors or unsaved data stop an installation before any SDK write',async t=>{const f=await fixture(t);await assert.rejects(installEngine({...f.options,mode:'enable',ensureIdle:async()=>{throw Error('editor connected')}}),/editor connected/);for(const n of assets)assert.deepEqual(await f.io.readAsset(n),f.stock[n])});

test('disable works from verified backups even when source build files are unavailable',async t=>{const f=await fixture(t);await installEngine({...f.options,mode:'enable'});await installEngine({...f.options,source:undefined,mode:'disable'});for(const n of assets)assert.deepEqual(await f.io.readAsset(n),f.stock[n])});
for(const step of [1,2,3,4,5,6,7])test('SIGKILL at SDK/cache stage '+step+' is recovered idempotently from the durable journal',async t=>{const f=await fixture(t);await assert.rejects(run(process.execPath,[fileURLToPath(new URL('./install-crash-child.mjs',import.meta.url)),f.root,String(step)]),e=>e.signal==='SIGKILL');let journal=JSON.parse(await readFile(join(f.options.directory,'state.json'),'utf8'));assert.equal(journal.installing,true);await writeFile(join(f.live,'sdk-all.cache'),'cache regenerated during interruption');const result=await installEngine({...f.options,mode:'sync'});assert.equal(result.recovered,true);for(const n of assets)assert.deepEqual(await f.io.readAsset(n),f.stock[n]);await installEngine({...f.options,mode:'sync'});journal=JSON.parse(await readFile(join(f.options.directory,'state.json'),'utf8'));assert.equal(journal.installing,false);assert.equal(journal.enabled,false)});
test('recovery refuses a foreign SDK inserted after the interrupted swap without overwriting it',async t=>{const f=await fixture(t);await assert.rejects(run(process.execPath,[fileURLToPath(new URL('./install-crash-child.mjs',import.meta.url)),f.root,'1']));const foreign=Buffer.from('foreign code');await writeFile(join(f.live,'sdk-all-min.js'),foreign);const before=await Promise.all(assets.map(n=>f.io.readAsset(n)));await assert.rejects(installEngine({...f.options,mode:'sync'}),/Unknown interrupted asset/);for(let i=0;i<assets.length;i++)assert.deepEqual(await f.io.readAsset(assets[i]),before[i])});
test('corrupt rollback payload is rejected before any restore write',async t=>{const f=await fixture(t);await assert.rejects(run(process.execPath,[fileURLToPath(new URL('./install-crash-child.mjs',import.meta.url)),f.root,'1']));const s=JSON.parse(await readFile(join(f.options.directory,'state.json'),'utf8'));await writeFile(join(f.options.directory,'blobs',s.transaction.before['sdk-all.js']),'broken backup');const before=await Promise.all(assets.map(n=>f.io.readAsset(n)));await assert.rejects(installEngine({...f.options,mode:'sync'}),/Corrupt backup/);for(let i=0;i<assets.length;i++)assert.deepEqual(await f.io.readAsset(assets[i]),before[i])});

test('disabled engine refuses unknown native bytecode during verification and enable before any overwrite',async t=>{
 const f=await fixture(t);await installEngine({...f.options,mode:'enable'});await installEngine({...f.options,mode:'disable'});
 await writeFile(join(f.live,'sdk-all.bin'),'foreign native bytecode');const before=await Promise.all(assets.map(n=>f.io.readAsset(n)));
 for(const mode of ['verify','enable']){await assert.rejects(installEngine({...f.options,mode}),/Unknown native bytecode/);for(let i=0;i<assets.length;i++)assert.deepEqual(await f.io.readAsset(assets[i]),before[i]);}
});
test('disabled engine permits a regenerated derived cache while retaining the verified bytecode',async t=>{
 const f=await fixture(t);await installEngine({...f.options,mode:'enable'});await installEngine({...f.options,mode:'disable'});await writeFile(join(f.live,'sdk-all.cache'),'fresh runtime cache');assert.equal((await installEngine({...f.options,mode:'verify'})).verified,true);
});
test('native font cache refresh may recompress verified SDKs without changing their contents',async t=>{
 const f=await fixture(t);await installEngine({...f.options,mode:'enable'});
 for(const n of ['sdk-all.js','sdk-all-min.js'])await writeFile(join(f.live,n+'.gz'),gzipSync(await f.io.readAsset(n),{level:1}));
 assert.equal((await installEngine({...f.options,mode:'verify'})).verified,true);
 await installEngine({...f.options,mode:'disable'});for(const n of assets)assert.deepEqual(await f.io.readAsset(n),f.stock[n]);
});
test('a gzip with different SDK contents is still rejected before any write',async t=>{
 const f=await fixture(t);await installEngine({...f.options,mode:'enable'});await writeFile(join(f.live,'sdk-all.js.gz'),gzipSync(Buffer.from('foreign code')));
 const before=await Promise.all(assets.map(n=>f.io.readAsset(n)));await assert.rejects(installEngine({...f.options,mode:'disable'}),/Unknown or mixed native gzip/);for(let i=0;i<assets.length;i++)assert.deepEqual(await f.io.readAsset(assets[i]),before[i]);
});

test('SDK verification can compare remote identities without transferring live binaries', async t => {
 const f=await fixture(t);await installEngine({...f.options,mode:'enable'});
 const {gunzipSync}=await import('node:zlib');
 const readIdentities=async names=>Object.fromEntries(await Promise.all(names.map(async name=>{
  const bytes=await f.io.readAsset(name);return[name,bytes===null?null:createHash('sha256').update(name.endsWith('.gz')?gunzipSync(bytes):bytes).digest('hex')];
 })));
 const options={...f.options,mode:'verify',readIdentities,readAsset:async()=>{throw Error('Unexpected SDK transfer')}};
 const result=await installEngine(options);assert.equal(result.verified,true);
 await writeFile(join(f.live,'sdk-all.js.gz'),gzipSync(Buffer.from('unknown SDK')));
 await assert.rejects(installEngine(options),/Unknown or mixed native gzip/);
});

test('identity verification rejects unknown native bytecode even when the SDK matches', async t => {
 const f=await fixture(t);await installEngine({...f.options,mode:'enable'});
 const {gunzipSync}=await import('node:zlib');
 await writeFile(join(f.live,'sdk-all.bin'),'foreign bytecode');
 const readIdentities=async names=>Object.fromEntries(await Promise.all(names.map(async name=>{
  const bytes=await f.io.readAsset(name);return[name,bytes===null?null:createHash('sha256').update(name.endsWith('.gz')?gunzipSync(bytes):bytes).digest('hex')];
 })));
 await assert.rejects(installEngine({...f.options,mode:'verify',readIdentities,readAsset:async()=>{throw Error('Unexpected SDK transfer')}}),/Unknown native bytecode|Incompatible native bytecode/);
});
