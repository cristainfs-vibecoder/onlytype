import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm, chmod, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyFiles, restoreFiles, verifyFiles, digest } from '../desktop/files.mjs';

test('additive layer upgrade verifies new originals and restores both generations', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'retail-additive-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const app = join(dir, 'app'), backup = join(dir, 'backup');
  await mkdir(app);
  await writeFile(join(app, 'old'), 'stock');
  await writeFile(join(app, 'login'), 'stock login');
  await applyFiles(app, backup, { old: digest('stock') }, { old: Buffer.from('old patch') });
  const originals = { old: digest('stock'), login: digest('stock login'), ui: null };
  const desired = { old: Buffer.from('new patch'), login: Buffer.from('patched login'), ui: Buffer.from('new ui') };
  await writeFile(join(app, 'login'), 'unexpected');
  await assert.rejects(applyFiles(app, backup, originals, desired, { upgrade: true }), /Unknown file/);
  assert.equal(await readFile(join(app, 'old'), 'utf8'), 'old patch');
  await writeFile(join(app, 'login'), 'stock login');
  await assert.rejects(applyFiles(app, backup, originals, desired, { upgrade: true, write: async () => { throw Error('interrupted'); } }), /interrupted/);
  await applyFiles(app, backup, originals, desired, { upgrade: true });
  await verifyFiles(app, backup);
  await assert.rejects(applyFiles(app, backup, { old: digest('stock') }, { old: Buffer.from('patch') }, { upgrade: true }), /another layer/);
  await assert.rejects(applyFiles(app, backup, { ...originals, old: digest('different stock') }, desired, { upgrade: true }), /another layer/);
  await restoreFiles(app, backup);
  assert.equal(await readFile(join(app, 'old'), 'utf8'), 'stock');
  assert.equal(await readFile(join(app, 'login'), 'utf8'), 'stock login');
  await assert.rejects(readFile(join(app, 'ui')), { code: 'ENOENT' });
});
import { seedPreferences } from '../desktop/preferences.mjs';

test('seed preferences preserves explicit choices, including empty and zero', () => {
  const values = new Map([['de-settings-zoom', '125'], ['de-settings-unit', '0'], ['ui-theme', '']]);
  const storage = { getItem: key => values.has(key) ? values.get(key) : null, setItem: (key, value) => values.set(key, value) };
  seedPreferences(storage);
  assert.equal(values.get('de-settings-zoom'), '125');
  assert.equal(values.get('de-settings-unit'), '0');
  assert.equal(values.get('ui-theme'), '');
  const fresh = new Map();
  seedPreferences({ getItem: key => fresh.get(key) ?? null, setItem: (key, value) => fresh.set(key, value) });
  assert.equal(fresh.get('de-settings-zoom'), '-2');
  assert.equal(fresh.get('de-settings-unit'), '1');
});

test('file layer verifies originals before writes; applies twice and restores exactly', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'retail-layer-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const app = join(directory, 'app'), backup = join(directory, 'backup');
  await mkdir(app);
  await writeFile(join(app, 'sdk.js'), 'original');
  await writeFile(join(app, 'removed'), 'plugin');
  const originals = { 'sdk.js': digest('original'), removed: digest('plugin'), 'new/plugin': null };
  const desired = { 'sdk.js': Buffer.from('patched'), removed: null, 'new/plugin': Buffer.from('added') };
  await assert.rejects(applyFiles(app, backup, { ...originals, removed: digest('wrong') }, desired), /Unknown/);
  assert.equal(await readFile(join(app, 'sdk.js'), 'utf8'), 'original');
  await applyFiles(app, backup, originals, desired);
  await applyFiles(app, backup, originals, desired);
  assert.equal(await readFile(join(backup, 'originals/sdk.js'), 'utf8'), 'original');
  await verifyFiles(app, backup);
  await writeFile(join(app, 'sdk.js'), 'external edit');
  await assert.rejects(restoreFiles(app, backup), /Unknown/);
  await writeFile(join(app, 'sdk.js'), 'patched');
  await restoreFiles(app, backup);
  await restoreFiles(app, backup);
  assert.equal(await readFile(join(app, 'sdk.js'), 'utf8'), 'original');
  assert.equal(await readFile(join(app, 'removed'), 'utf8'), 'plugin');
  await assert.rejects(readFile(join(app, 'new/plugin')), { code: 'ENOENT' });
});

test('file layer refuses traversal and symlink escapes', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'retail-layer-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await assert.rejects(applyFiles(directory, join(directory, 'backup'), { '../escape': null }, { '../escape': Buffer.from('bad') }), /path/);
  const { symlink } = await import('node:fs/promises');
  await symlink(tmpdir(), join(directory, 'link'));
  await assert.rejects(applyFiles(directory, join(directory, 'backup'), { 'link/escape': null }, { 'link/escape': Buffer.from('bad') }), /[Ss]ymlink/);
});

test('interrupted upgrade journals old and new hashes until verified and rolls back prior bytes',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'retail-upgrade-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const app=join(dir,'app'),backup=join(dir,'backup');await mkdir(app);
 const originals={a:null,b:null};await applyFiles(app,backup,originals,{a:Buffer.from('old a'),b:Buffer.from('old b')});
 const previous=await readFile(join(backup,'state.json'));
 let writes=0;
 await assert.rejects(applyFiles(app,backup,originals,{a:Buffer.from('new a'),b:Buffer.from('new b')},{upgrade:true,write:async(path,bytes)=>{
  if(++writes===2){assert.deepEqual(await readFile(join(backup,'state.json')),previous);throw Error('injected write failure');}
  await writeFile(path,bytes);
 }}),/injected write failure/);
 assert.equal(writes,2);assert.equal(await readFile(join(app,'a'),'utf8'),'old a');assert.equal(await readFile(join(app,'b'),'utf8'),'old b');
 assert.deepEqual(await readFile(join(backup,'state.json')),previous);await verifyFiles(app,backup);
 // Simulate a process interruption: only one of the two new files was written.
 const state=JSON.parse(previous);for(const [name,e]of Object.entries(state.files)){e.previousPatched=e.patched;e.patched=digest('new '+name);}
 await writeFile(join(backup,'pending.json'),JSON.stringify(state));await writeFile(join(app,'a'),'new a');
 await restoreFiles(app,backup);await assert.rejects(readFile(join(app,'b')),{code:'ENOENT'});
});

test('unique atomic writes remove exact stale retail temps and preserve lookalikes',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'retail-temp-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const app=join(dir,'app'),backup=join(dir,'backup');await mkdir(app);
 await writeFile(join(app,'a.11111111-1111-4111-8111-111111111111.tmp'),'interrupted');
 await writeFile(join(app,'a.retail-new-not-ours'),'keep');
 await applyFiles(app,backup,{a:null},{a:Buffer.from('installed')});await verifyFiles(app,backup);
 await assert.rejects(readFile(join(app,'a.11111111-1111-4111-8111-111111111111.tmp')),{code:'ENOENT'});
 assert.equal(await readFile(join(app,'a.retail-new-not-ours'),'utf8'),'keep');
});

test('failed reapply restores web native agent journals modes and prior Info.plist',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'retail-reapply-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const app=join(dir,'app');await mkdir(app);const backups=['web','native','agent'].map(n=>join(dir,n));
 for(let i=0;i<backups.length;i++)await applyFiles(app,backups[i],{['layer'+i]:null},{['layer'+i]:Buffer.from('prior '+i)});
 await writeFile(join(app,'Info.plist'),'prior identity');await chmod(join(app,'layer1'),0o600);
 const {withLayerRollback}=await import('../desktop/files.mjs');
 await assert.rejects(withLayerRollback(app,backups,['layer0','layer1','layer2','Info.plist'],async()=>{
  for(let i=0;i<backups.length;i++)await applyFiles(app,backups[i],{['layer'+i]:null},{['layer'+i]:Buffer.from('new '+i)},{upgrade:true});
  await chmod(join(app,'layer1'),0o755);await writeFile(join(app,'Info.plist'),'new identity');throw Error('injected signing failure');
 }),/injected signing failure/);
 for(let i=0;i<backups.length;i++){await verifyFiles(app,backups[i]);assert.equal(await readFile(join(app,'layer'+i),'utf8'),'prior '+i);}
 assert.equal(await readFile(join(app,'Info.plist'),'utf8'),'prior identity');assert.equal((await stat(join(app,'layer1'))).mode&0o777,0o600);
});
