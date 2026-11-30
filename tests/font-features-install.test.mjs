import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { installFontFeatures, digest } from '../extensions/font-features/install-core.mjs';
import { runInNewContext } from 'node:vm';

test('the installer selects the pinned original loader from backups or the image', async () => {
  const code = await readFile(new URL('../extensions/font-features/install.mjs', import.meta.url), 'utf8');
  const constants = code.slice(code.indexOf('const originalLoader ='), code.indexOf('const converter ='));
  const selection = code.slice(code.indexOf('    const original = await optional('), code.indexOf("    source['sdk-all.bin']"));
  const loader = '1842c0c31f598b8d27240dcf483bb96996a2d5a59b5e11e0227f039e6881608d';
  for (const backedUp of [true, false]) {
    const source = {}, reads = [];
    await runInNewContext(`(async () => { ${constants}\n${selection} })()`, {
      source, directory: '/fixture', join, paths: { 'fonts.js': 'loader' }, gzipSync: bytes => 'gz:' + bytes,
      optional: async path => { reads.push(path); return backedUp ? path.split('/').at(-1) : null; },
      remote: async path => { assert.equal(backedUp, false); assert.equal(path, 'loader'); return loader; },
      digest: bytes => bytes,
    });
    assert.deepEqual(source, { 'fonts.js': loader, 'fonts.js.gz': 'gz:' + loader });
    assert.deepEqual(reads, ['/fixture/blobs/' + loader]);
  }
  await assert.rejects(runInNewContext(`(async () => { ${constants}\n${selection} })()`, {
    source: {}, directory: '/fixture', join, paths: {}, optional: async () => null, gzipSync: bytes => bytes,
    remote: async () => 'unrecognized loader', digest: bytes => bytes,
  }), /Missing pinned original font loader/);
  const manifest = JSON.parse(await readFile(new URL('../extensions/font-features/assets/manifest.json', import.meta.url)));
  assert.equal(Object.hasOwn(manifest.hashes, 'fonts.js'), false);
});


async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'onlyoffice-font-install-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const original = { x2t: Buffer.from('original converter'), 'sdk.js.gz': gzipSync(Buffer.from('original sdk')), cache: null, metadata: Buffer.from('original metadata') };
  const source = { x2t: Buffer.from('maintained converter'), 'sdk.js.gz': gzipSync(Buffer.from('maintained sdk')), cache: null, metadata: Buffer.from('maintained metadata') };
  let live = { ...original }, writes = 0, flushFailure = false;
  const options = {
    directory, names: Object.keys(original), source, revision: 'a'.repeat(64), baseline: original,
    derived: ['cache'], ensureIdle: async () => {}, flush: async () => { if (flushFailure) { flushFailure = false; throw Error('flush failed'); } },
    readAsset: async n => live[n], putAsset: async (n, b) => { writes++; live[n] = b; },
  };
  return { options, original, source, get live() { return live; }, get writes() { return writes; }, failFlush() { flushFailure = true; } };
}
test('the entire font tuple and engine metadata are restored byte for byte on disable', async t => {
  const f = await fixture(t);
  await installFontFeatures({ ...f.options, mode: 'enable' });
  assert.deepEqual(f.live, f.source);
  f.live.cache = Buffer.from('runtime generated cache');
  assert.equal((await installFontFeatures({ ...f.options, mode: 'verify' })).verified, true);
  await installFontFeatures({ ...f.options, mode: 'disable', source: undefined });
  assert.deepEqual(f.live, f.original);
});
test('a failed publication rolls back the converter, SDK and metadata together', async t => {
  const f = await fixture(t); f.failFlush();
  await assert.rejects(installFontFeatures({ ...f.options, mode: 'enable' }), /flush failed/);
  assert.deepEqual(f.live, f.original);
  assert.equal((await installFontFeatures({ ...f.options, mode: 'verify' })).enabled, false);
});
test('unknown assets and corrupt rollback blobs are rejected before any write', async t => {
  const f = await fixture(t); f.live.x2t = Buffer.from('foreign');
  await assert.rejects(installFontFeatures({ ...f.options, mode: 'enable' }), /Unknown/);
  assert.equal(f.writes, 0);
  f.live.x2t = f.original.x2t;
  await installFontFeatures({ ...f.options, mode: 'enable' });
  const count = f.writes;
  await writeFile(join(f.options.directory, 'blobs', digest(f.original.x2t)), 'corrupt');
  await assert.rejects(installFontFeatures({ ...f.options, mode: 'disable' }), /Corrupt/);
  assert.equal(f.writes, count);
});
test('recompression of the same JavaScript remains valid; an unknown payload does not', async t => {
  const f = await fixture(t); await installFontFeatures({ ...f.options, mode: 'enable' });
  f.live['sdk.js.gz'] = gzipSync(Buffer.from('maintained sdk'), { level: 1 });
  assert.equal((await installFontFeatures({ ...f.options, mode: 'verify' })).verified, true);
  f.live['sdk.js.gz'] = gzipSync(Buffer.from('foreign sdk'));
  await assert.rejects(installFontFeatures({ ...f.options, mode: 'verify' }), /Unknown/);
});
test('interrupted mixed tuples recover from the journal and preserve foreign changes', async t => {
  const f = await fixture(t);
  await installFontFeatures({ ...f.options, mode: 'enable' });
  const path = join(f.options.directory, 'state.json');
  const enabled = JSON.parse(await readFile(path));
  const original = JSON.parse(await readFile(join(f.options.directory, 'originals.json')));
  const previous = { ...enabled, enabled: false, ready: false, current: original.assets };
  await writeFile(path, JSON.stringify({ ...previous, installing: true, transaction: { before: previous.current, after: enabled.current, previous, target: enabled } }));
  f.live.metadata = f.original.metadata;
  assert.equal((await installFontFeatures({ ...f.options, mode: 'verify' })).recoveryRequired, true);
  f.live.x2t = Buffer.from('foreign converter');
  const count = f.writes;
  await assert.rejects(installFontFeatures({ ...f.options, mode: 'sync' }), /Unknown/);
  assert.equal(f.writes, count);
  f.live.x2t = f.source.x2t;
  assert.equal((await installFontFeatures({ ...f.options, mode: 'sync' })).recovered, true);
  assert.deepEqual(f.live, f.original);
});

async function revisionFixture(t) {
  const f = await fixture(t);
  await installFontFeatures({ ...f.options, mode: 'enable' });
  const snapshotPath = join(f.options.directory, 'previous.json');
  await writeFile(snapshotPath, await readFile(join(f.options.directory, 'state.json')));
  const nextSource = { ...f.source, x2t: Buffer.from('next converter') };
  await installFontFeatures({ ...f.options, source: nextSource, revision: 'b'.repeat(64), mode: 'enable' });
  return { f, snapshotPath, nextSource };
}
test('restore selects the saved revision rather than the original baseline', async t => {
  const { f, snapshotPath } = await revisionFixture(t);
  await installFontFeatures({ ...f.options, mode: 'restore', snapshotPath });
  assert.deepEqual(f.live, f.source);
  assert.equal(f.live.x2t.toString(), 'maintained converter');
  const restored = JSON.parse(await readFile(join(f.options.directory, 'state.json')));
  assert.equal(restored.revision, 'a'.repeat(64));
  assert.equal(restored.enabled, true);
  assert.equal((await installFontFeatures({ ...f.options, mode: 'verify' })).verified, true);
});
test('restore refuses a corrupt saved asset without publishing any bytes', async t => {
  const { f, snapshotPath, nextSource } = await revisionFixture(t);
  await writeFile(join(f.options.directory, 'blobs', digest(f.source.x2t)), 'corrupt');
  const writes = f.writes;
  await assert.rejects(installFontFeatures({ ...f.options, mode: 'restore', snapshotPath }), /Corrupt/);
  assert.equal(f.writes, writes);
  assert.deepEqual(f.live, nextSource);
});
test('restore refuses an incomplete snapshot before publication', async t => {
  const { f, snapshotPath, nextSource } = await revisionFixture(t);
  const saved = JSON.parse(await readFile(snapshotPath));
  delete saved.current.metadata;
  await writeFile(snapshotPath, JSON.stringify(saved));
  const writes = f.writes;
  await assert.rejects(installFontFeatures({ ...f.options, mode: 'restore', snapshotPath }), /Invalid.*snapshot/);
  assert.equal(f.writes, writes);
  assert.deepEqual(f.live, nextSource);
});

test('verification can check identities without transferring live tuple assets', async t => {
  const f = await fixture(t);
  await installFontFeatures({ ...f.options, mode: 'enable' });
  const { gunzipSync } = await import('node:zlib');
  const { createHash } = await import('node:crypto');
  const identities = async names => Object.fromEntries(names.map(name => {
    const value = f.live[name];
    return [name, value === null ? null : createHash('sha256').update(name.endsWith('.gz') ? gunzipSync(value) : value).digest('hex')];
  }));
  const options = { ...f.options, mode: 'verify', readIdentities: identities,
    readAsset: async () => { throw Error('Unexpected live asset transfer'); } };
  assert.equal((await installFontFeatures(options)).verified, true);
  f.live.x2t = Buffer.from('unknown converter');
  await assert.rejects(installFontFeatures(options), /Unknown font tuple asset/);
});

test('identity verification still checks rollback blobs before trusting the live tuple', async t => {
  const f = await fixture(t);
  await installFontFeatures({ ...f.options, mode: 'enable' });
  await writeFile(join(f.options.directory, 'blobs', digest(f.source.x2t)), 'corrupt backup');
  await assert.rejects(installFontFeatures({ ...f.options, mode: 'verify',
    readAsset: async () => { throw Error('Unexpected live asset transfer'); },
    readIdentities: async () => { throw Error('Backups must be checked first'); } }), /Corrupt font backup/);
});

async function addedPdfFixture(t){
 const f=await fixture(t);await installFontFeatures({...f.options,mode:'enable'});
 const snapshotPath=join(f.options.directory,'old-tuple.json');await writeFile(snapshotPath,await readFile(join(f.options.directory,'state.json')));
 const originalPdf=Buffer.from('recognized original PDF writer');f.live['libPdfFile.so']=originalPdf;
 const options={...f.options,names:[...f.options.names,'libPdfFile.so'],source:{...f.source,'libPdfFile.so':Buffer.from('fixed PDF writer')},
  baselineAdditions:{'libPdfFile.so':digest(originalPdf)},revision:'c'.repeat(64)};
 return {f,options,originalPdf,snapshotPath};
}
test('recognized PDF tuple extension upgrades an old installation and restores its exact original writer',async t=>{
 const {f,options,originalPdf}=await addedPdfFixture(t);
 await installFontFeatures({...options,mode:'enable'});assert.deepEqual(f.live,options.source);
 assert.equal((await installFontFeatures({...options,mode:'verify'})).verified,true);
 await installFontFeatures({...options,mode:'disable'});assert.deepEqual(f.live,{...f.original,'libPdfFile.so':originalPdf});
});
test('an unknown PDF writer cannot be adopted as an old tuple extension',async t=>{
 const {f,options}=await addedPdfFixture(t);f.live['libPdfFile.so']=Buffer.from('foreign PDF writer');const writes=f.writes;
 await assert.rejects(installFontFeatures({...options,mode:'enable'}),/Unknown.*baseline|Unknown.*extension/);assert.equal(f.writes,writes);
});
test('a failed extended tuple publication rolls back SDK and original PDF together',async t=>{
 const {f,options,originalPdf}=await addedPdfFixture(t);f.failFlush();
 await assert.rejects(installFontFeatures({...options,mode:'enable'}),/flush failed/);
 assert.deepEqual(f.live,{...f.source,'libPdfFile.so':originalPdf});
});
test('restoring a pre-PDF snapshot uses its pinned original writer without weakening missing-asset validation',async t=>{
 const {f,options,originalPdf,snapshotPath}=await addedPdfFixture(t);await installFontFeatures({...options,mode:'enable'});
 await installFontFeatures({...options,mode:'restore',snapshotPath});assert.deepEqual(f.live,{...f.source,'libPdfFile.so':originalPdf});
 const saved=JSON.parse(await readFile(snapshotPath));delete saved.current.metadata;await writeFile(snapshotPath,JSON.stringify(saved));const writes=f.writes;
 await assert.rejects(installFontFeatures({...options,mode:'restore',snapshotPath}),/Invalid.*snapshot/);assert.equal(f.writes,writes);
});

test('an old loader tuple migrates atomically to native rendering and its snapshot remains restorable', async t => {
  const f = await fixture(t);
  const original = Buffer.from('original font loader'), legacy = Buffer.from('legacy font loader');
  const originalGzip = gzipSync(original, { level: 9 }), legacyGzip = gzipSync(legacy);
  Object.assign(f.original, { 'fonts.js': original, 'fonts.js.gz': originalGzip });
  Object.assign(f.source, { 'fonts.js': legacy, 'fonts.js.gz': legacyGzip });
  Object.assign(f.live, f.original);
  const options = { ...f.options, names: Object.keys(f.original) };
  await installFontFeatures({ ...options, mode: 'enable' });
  const snapshotPath = join(options.directory, 'legacy.json');
  await writeFile(snapshotPath, await readFile(join(options.directory, 'state.json')));
  const source = { ...f.source, 'fonts.js': original, 'fonts.js.gz': originalGzip };
  f.failFlush();
  await assert.rejects(installFontFeatures({ ...options, source, mode: 'enable' }), /flush failed/);
  assert.deepEqual(f.live, f.source);
  await installFontFeatures({ ...options, source, revision: 'b'.repeat(64), mode: 'enable' });
  assert.deepEqual(f.live, source);
  assert.equal((await installFontFeatures({ ...options, mode: 'verify' })).verified, true);
  await installFontFeatures({ ...options, mode: 'restore', snapshotPath });
  assert.deepEqual(f.live, f.source);
  await installFontFeatures({ ...options, mode: 'disable' });
  assert.deepEqual(f.live, f.original);
});
