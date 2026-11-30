import { layout, assertEngineRoot, readEngineImage } from '../../server/paths.mjs';
import { readFile, writeFile, mkdir, rm, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { gzipSync, gunzipSync } from 'node:zlib';
import { atomicWrite } from '../../server/files.mjs';
import { nativeCacheTag } from '../contextual-indent/cache-tag.mjs';
import { installFontFeatures, digest } from './install-core.mjs';
import { readRemoteIdentities } from '../contextual-indent/asset-identities.mjs';
import { loadWheelZoomAssets } from '../wheel-zoom/assets.mjs';

assertEngineRoot();
const run = promisify(execFile), root = fileURLToPath(new URL('../../', import.meta.url));
const directory = join(layout.dataRoot, 'font-features'), assetRoot = join(root, 'extensions/font-features/assets');
const container = layout.container, ds = '/var/www/onlyoffice/documentserver/';
const originalLoader = '1842c0c31f598b8d27240dcf483bb96996a2d5a59b5e11e0227f039e6881608d';
const originalLoaderGzip = '8f4ba458671028e36d5260b11aa6d15786223c4ac8502e645b369ff45251cf18';
const originalWasm = '6b27107256a1df72419ac2b4894c65f9f6f0585ac303b8f3158dc441281e4482';
const converter = ds + 'server/FileConverter/bin/', sdk = ds + 'sdkjs/word/';
const documentHolder = ds + 'web-apps/apps/documenteditor/main/app/controller/DocumentHolder.js';
const paths = Object.fromEntries([
  ...['sdk-all.js', 'sdk-all.js.gz', 'sdk-all-min.js', 'sdk-all-min.js.gz', 'sdk-all.bin', 'sdk-all.cache'].map(n => [n, sdk + n]),
  ...['x2t', 'x2t.font-features', 'libfontfeatures.so', 'libPdfFile.so'].map(n => [n, converter + n]),
  ...['fonts_native.js', 'fonts_native.js.gz', 'fonts.js', 'fonts.js.gz'].map(n => [n, ds + 'sdkjs/common/libfont/engine/' + n]),
  ['DocumentHolder.js', documentHolder],
  ['DocumentHolder.js.gz', documentHolder + '.gz'],
  ['@contextual-state', join(layout.dataRoot, 'contextual-indent/state.json')],
]);
async function optional(path) { try { return await readFile(path); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } }
const json = async path => { const b = await optional(path); return b === null ? null : JSON.parse(b); };
const docker = async (...args) => (await run('docker', ['--context', layout.context, ...args], { encoding: 'buffer', timeout: 30000, maxBuffer: 134217728 })).stdout;
async function remote(path) {
  return docker('exec', container, 'sh', '-ec', 'if [ -f "$1" ]; then cat "$1"; else exit 44; fi', 'read', path).catch(e => { if (e.code === 44) return null; throw e; });
}
const readAsset = n => n === '@contextual-state' ? optional(paths[n]) : remote(paths[n]);
async function readIdentities(names) {
  const actual = await readRemoteIdentities({ paths: Object.fromEntries(names.filter(n => n !== '@contextual-state').map(n => [n, paths[n]])), container });
  if (names.includes('@contextual-state')) actual['@contextual-state'] = digest(await optional(paths['@contextual-state']));
  return actual;
}
async function putAsset(n, bytes) {
  if (n === '@contextual-state') { if (bytes === null) throw Error('Missing engine revision'); return atomicWrite(paths[n], bytes); }
  if (bytes === null) { await docker('exec', container, 'rm', '-f', paths[n]); return; }
  const staging = join(directory, 'staging');
  await writeFile(staging, bytes, { mode: 0o600 });
  const temporary = paths[n] + '.font-features-new';
  await docker('cp', staging, container + ':' + temporary);
  await docker('exec', container, 'sh', '-ec', 'chmod "$1" "$2"; mv "$2" "$3"', 'publish', n.startsWith('x2t') ? '755' : '644', temporary, paths[n]);
}
async function ensureIdle() {
  try { if ((await run('lsof', ['-t', `-iTCP:${layout.bridgePort}`, '-sTCP:LISTEN'])).stdout.trim()) throw Error('Stop the test bridge before changing its engine'); }
  catch (e) { if (e.code !== 1) throw e; }
  for (const entry of await readdir(join(layout.dataRoot, 'sessions'), { withFileTypes: true }).catch(e => { if (e.code === 'ENOENT') return []; throw e; })) {
    if (!entry.isDirectory() || !/^[a-f0-9-]{36}$/.test(entry.name)) continue;
    const s = await json(join(layout.dataRoot, 'sessions', entry.name, 'session.json'));
    if (s && (!s.closed || s.activeEditors > 0 || s.inflight || s.version > Math.max(s.committed || 0, s.recovered || 0))) throw Error('Preserve pending test documents and close editors before installation');
  }
}
async function flush() {
  const fonts = (await remote(ds + '.mac-fonts-cache-revision').then(b => b || remote(ds + '.mac-fonts-revision'))).toString().trim();
  if (!/^[a-f0-9]{64}(?:_web_[a-f0-9]{16})?$/.test(fonts)) throw Error('Unknown font catalog revision');
  let tag = fonts;
  for (const [name, prefix] of [['grid', 'grid'], ['style-editor', 'style'], ['header', 'header']]) {
    const state = await json(join(layout.dataRoot, name, 'state.json'));
    if (state?.ready && /^[a-f0-9]{16}$/.test(state.revision)) tag += `_${prefix}_${state.revision}`;
  }
  tag += nativeCacheTag(await json(paths['@contextual-state']));
  await docker('exec', container, '/usr/bin/documentserver-flush-cache.sh', '--hash', tag);
}
const mode = process.argv[2] || 'status';
if (mode === 'status') { const s = await json(join(directory, 'state.json')); console.log(JSON.stringify(s ? { enabled: s.enabled, ready: s.ready, installing: s.installing, revision: s.revision } : { enabled: false })); process.exit(0); }
if (!['enable', 'disable', 'verify', 'sync', 'restore'].includes(mode)) throw Error('Use enable, disable, verify, sync, restore or status');
if (mode === 'restore' && !process.argv[3]) throw Error('Use restore <snapshot.json>');
const snapshotPath = mode === 'restore' ? resolve(root, process.argv[3]) : undefined;
await mkdir(directory, { recursive: true, mode: 0o700 });
const lock = join(layout.dataRoot, 'extensions-install.lock');
let locked = false;
for (let n = 0; n < 40 && !locked; n++) {
  try { await run('/usr/bin/shlock', ['-p', String(process.pid), '-f', lock]); locked = true; }
  catch (e) { if (e.code !== 1) throw e; await new Promise(resolve => setTimeout(resolve, 200)); }
}
if (!locked) throw Error('Another extension installation is running');
try {
  const acceptedImages = layout.packaged ? await json(join(layout.engineAssetsRoot, 'engine-manifest.json')) : null;
  const actualImage = (await docker('inspect', '--format', layout.packaged ? '{{.Image}}' : '{{.Config.Image}}', container)).toString().trim();
  if (acceptedImages ? ![acceptedImages.imageId, ...acceptedImages.legacyImageIds].includes(actualImage) : actualImage !== readEngineImage()) throw Error('Unknown engine image');
  if ((await docker('exec', container, 'dpkg-query', '-W', '-f=${Version}', 'onlyoffice-documentserver')).toString().trim() !== '10.0.0-169') throw Error('Unknown engine version');
  const graphics = (await docker('exec', container, 'sha256sum', converter + 'libgraphics.so')).toString().split(/\s/)[0];
  if (graphics !== '9966f35d5868332edf0e456c217178f35893db10fbbdd4c8f1472e754e778006') throw Error('Unknown native shaping ABI');
  let source, revision, baseline;
  const state = await json(join(directory, 'state.json'));
  const manifest = mode === 'enable' ? await json(join(assetRoot, 'manifest.json')) : null;
  if (mode === 'enable' && (manifest?.version !== '10.0.0-169' || manifest.graphics !== graphics || !manifest.sourceHashes))
    throw Error('Unknown font build manifest');
  const wheel = await loadWheelZoomAssets(manifest?.sourceHashes);
  if (mode === 'enable') {
    const wasm = (await docker('exec', container, 'sha256sum', ds + 'sdkjs/common/libfont/engine/fonts.wasm')).toString().split(/\s/)[0];
    if (wasm !== originalWasm) throw Error('Unrecognized font loader ABI');
  }
  if (mode === 'enable') {
    revision = manifest.revision; source = {};
    for (const [n, hash] of Object.entries(manifest.hashes)) {
      source[n] = await readFile(join(assetRoot, n));
      if (digest(source[n]) !== hash) throw Error('Font build hash mismatch: ' + n);
    }
    for (const [n, hash] of Object.entries(manifest.sdk)) {
      source[n] = await readFile(join(layout.engineAssetsRoot, n));
      if (digest(source[n]) !== hash) throw Error('SDK build hash mismatch: ' + n);
      source[n + '.gz'] = gzipSync(source[n]);
    }
    source['fonts_native.js.gz'] = gzipSync(source['fonts_native.js']);
    const original = await optional(join(directory, 'blobs', originalLoader)) || await remote(paths['fonts.js']);
    if (digest(original) !== originalLoader) throw Error('Missing pinned original font loader');
    source['fonts.js'] = original;
    source['fonts.js.gz'] = gzipSync(original);
    source['sdk-all.bin'] = source['sdk-all.cache'] = null;
    Object.assign(source, wheel.patched);
    const nativeState = await json(paths['@contextual-state']);
    if (!nativeState?.enabled || nativeState.installing) throw Error('A verified maintained SDK baseline is required');
    source['@contextual-state'] = Buffer.from(JSON.stringify({ ...nativeState, enabled: true, installing: false, built: manifest.sdk,
      fontFeaturesRevision: revision, current: Object.fromEntries(Object.keys(source).filter(n => n.startsWith('sdk-all')).map(n => [n, digest(source[n])])) }));
    if (!state) {
      baseline = Object.fromEntries(await Promise.all(Object.keys(paths).map(async n => [n, await readAsset(n)])));
      for (const [n, hash] of Object.entries({ x2t: '464346684b66ba4b2bd451088fa48c48111652cde531f0d19329ca7f850bd9cf', 'fonts_native.js': '3f9af4f52ceef81ac75b0bbced30058f3dc204f88f4baa3023cd09e746cf6c56', 'sdk-all.js': '507d344cbfccf14671884d0f16c20330e36528a10309b11c5c3a8a32efeeba93', 'sdk-all-min.js': '03701f34c825b771921f7f2b5f7ae374c29128aea3a00ad7739f996c202a11c5', 'x2t.font-features': null, 'libfontfeatures.so': null, 'sdk-all.bin': null, 'libPdfFile.so':'d4e62f1b4efd76a9eea6713e60e9fb1933dc421ca1c9a1e619e01abddf3df6ed' }))
        if (digest(baseline[n]) !== hash) throw Error('Unknown baseline asset: ' + n);
      for (const n of ['fonts_native.js', 'sdk-all.js', 'sdk-all-min.js'])
        if (digest(gunzipSync(baseline[n + '.gz'])) !== digest(baseline[n])) throw Error('Unknown baseline gzip: ' + n);
      if (digest(baseline['DocumentHolder.js']) !== digest(wheel.original['DocumentHolder.js']) ||
          digest(gunzipSync(baseline['DocumentHolder.js.gz'])) !== digest(wheel.original['DocumentHolder.js']))
        throw Error('Unknown baseline zoom controller');
    }
  } else revision = state?.revision;
  const result = await installFontFeatures({ directory, names: Object.keys(paths), derived: ['sdk-all.cache'], mode, source, revision, baseline,
    baselineAdditions: { 'libPdfFile.so': 'd4e62f1b4efd76a9eea6713e60e9fb1933dc421ca1c9a1e619e01abddf3df6ed',
      'fonts.js': originalLoader, 'fonts.js.gz': originalLoaderGzip,
      ...Object.fromEntries(Object.entries(wheel.original).map(([n, bytes]) => [n, digest(bytes)])) },
    baselineAssets: wheel.original,
    readAsset, readIdentities, putAsset, flush, ensureIdle, snapshotPath });
  console.log(JSON.stringify(result));
} finally { await rm(join(directory, 'staging'), { force: true }); await rm(lock, { force: true }); }
