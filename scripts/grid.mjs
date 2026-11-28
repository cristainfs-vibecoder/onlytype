import { layout, assertEngineRoot } from '../server/paths.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { patchController, hashes, version } from '../extensions/grid/patch.mjs';
import { bundleRuntime } from '../extensions/grid/bundle.mjs';
import { atomicWrite, readJSON } from '../server/files.mjs';
import { nativeCacheTag } from '../extensions/contextual-indent/cache-tag.mjs';

assertEngineRoot();
const execute = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const directory = join(layout.dataRoot, 'grid');
const statePath = join(directory, 'state.json');
const base = '/var/www/onlyoffice/documentserver';
const controller = `${base}/web-apps/apps/documenteditor/main/app/controller/ViewTab.js`;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const optionalJSON = path => readJSON(path).catch(error => { if (error.code !== 'ENOENT') throw error; return null; });
const docker = (...args) => execute('docker', ['--context', layout.context, ...args], { encoding: 'buffer', maxBuffer: 2097152, timeout: 5000 });
const get = async path => (await docker('exec', layout.container, 'cat', path)).stdout;
async function put(path, bytes, staging) {
  const file = join(staging, 'asset');
  await writeFile(file, bytes, { mode: 0o600 });
  await docker('cp', file, `${layout.container}:${path}.local-grid-new`);
  await docker('exec', layout.container, 'sh', '-c', 'chmod 644 "$1" && mv "$1" "$2"', 'install', `${path}.local-grid-new`, path);
}
async function flush(revision) {
  const fonts = (await get(`${base}/.mac-fonts-cache-revision`).catch(() => get(`${base}/.mac-fonts-revision`))).toString().trim();
  if (!/^[a-f0-9]{64}(?:_web_[a-f0-9]{16})?$/.test(fonts)) throw new Error('Revisão das fontes não identificada.');
  const styles = await optionalJSON(join(layout.dataRoot, 'style-editor/state.json'));
  const header = await optionalJSON(join(layout.dataRoot, 'header/state.json'));
  const nativeState = await optionalJSON(join(layout.dataRoot, 'contextual-indent/state.json'));
  const tag = fonts + (revision ? `_grid_${revision}` : '') + (styles?.ready ? `_style_${styles.revision}` : '') + (header?.ready ? `_header_${header.revision}` : '');
  await docker('exec', layout.container, '/usr/bin/documentserver-flush-cache.sh', '--hash', tag + nativeCacheTag(nativeState));
}

async function readAssets(state) {
  const [plain, compressed] = await Promise.all([get(controller), get(`${controller}.gz`)]);
  const plainHash = digest(plain);
  let compressedHash;
  try { compressedHash = digest(gunzipSync(compressed)); }
  catch { throw new Error('Interface desconhecida: gzip inválido. Nenhum arquivo será sobrescrito.'); }
  const accepted = [hashes.controller, state?.patched, state?.previousPatched];
  if (!accepted.includes(plainHash) || !accepted.includes(compressedHash)) {
    throw new Error('Interface desconhecida. Nenhum arquivo será sobrescrito.');
  }
  return { plain, compressed, plainHash, compressedHash };
}

async function originalAssets(live) {
  const original = live.plainHash === hashes.controller ? live.plain
    : live.compressedHash === hashes.controller ? gunzipSync(live.compressed)
    : await readFile(join(directory, 'controller.original.js'));
  const compressed = live.compressedHash === hashes.controller ? live.compressed
    : await readFile(join(directory, 'controller.original.js.gz'));
  if (digest(original) !== hashes.controller || digest(gunzipSync(compressed)) !== hashes.controller) {
    throw new Error('Backup original incompatível; restauração recusada.');
  }
  return { original, compressed };
}

async function restoreOwned(state) {
  if (!state) return false;
  const live = await readAssets(state);
  if (live.plainHash === hashes.controller && live.compressedHash === hashes.controller) {
    if (state.patched || state.previousPatched) await flush(null);
    return true;
  }
  const { original, compressed } = await originalAssets(live);
  const staging = await mkdtemp(join(tmpdir(), 'onlyoffice-grid-restore-'));
  try {
    await put(controller, original, staging);
    await put(`${controller}.gz`, compressed, staging);
    await flush(null);
    return true;
  } finally { await rm(staging, { recursive: true, force: true }); }
}

async function run() {
  const state = await optionalJSON(statePath);
  let operation = process.argv[2] || 'status';
  if (operation === 'status') { console.log(JSON.stringify(state || { ready: false })); return; }
  if (!['enable', 'disable', 'sync'].includes(operation)) throw new Error('Use enable, disable, sync ou status.');
  if (operation === 'sync' && state?.installing) operation = 'disable';
  if (operation === 'sync' && !state?.ready) return;
  // Journal before every fallible preflight read, including reconciliation of an existing patch.
  await atomicWrite(statePath, JSON.stringify({ ...state, ready: false, installing: true }));
  try {
    const installed = (await docker('exec', layout.container, 'dpkg-query', '-W', '-f=${Version}', 'onlyoffice-documentserver')).stdout.toString().trim();
    if (installed !== version) throw new Error(`Grade desativada: versão incompatível (${installed}).`);
    const nativeState = await readJSON(join(layout.dataRoot, 'contextual-indent/state.json')).catch(error => { if (error.code !== 'ENOENT') throw error; return null; });
    const actualSdk = {};
    for (const [kind, path] of [['sdk', 'sdk-all.js'], ['sdkMin', 'sdk-all-min.js']]) {
      const hash = (await docker('exec', layout.container, 'sha256sum', `${base}/sdkjs/word/${path}`)).stdout.toString().split(/\s/)[0];
      actualSdk[path] = hash;
    }
    const stock = actualSdk['sdk-all.js'] === hashes.sdk && actualSdk['sdk-all-min.js'] === hashes.sdkMin;
    const acceptedPair = ([hashes.sdkMaintained, hashes.sdkMaintainedPrevious].includes(actualSdk['sdk-all.js']) && actualSdk['sdk-all-min.js'] === hashes.sdkMinMaintained)
      || ([hashes.sdkGlyphPhase, hashes.sdkGlyphPhasePrevious].includes(actualSdk['sdk-all.js']) && actualSdk['sdk-all-min.js'] === hashes.sdkMinGlyphPhase && /^[a-f0-9]{64}$/.test(nativeState?.fontFeaturesRevision || ''))
      || (actualSdk['sdk-all.js'] === hashes.sdkParagraphComposer && actualSdk['sdk-all-min.js'] === hashes.sdkMinParagraphComposer && /^[a-f0-9]{64}$/.test(nativeState?.fontFeaturesRevision || ''))
      || ([hashes.sdkFontFeatures, hashes.sdkFontFeaturesPrevious].includes(actualSdk['sdk-all.js']) && actualSdk['sdk-all-min.js'] === hashes.sdkMinFontFeatures && /^[a-f0-9]{64}$/.test(nativeState?.fontFeaturesRevision || ''))
      || (actualSdk['sdk-all.js'] === hashes.sdkStyleHyphenation && actualSdk['sdk-all-min.js'] === hashes.sdkMinStyleHyphenation && /^[a-f0-9]{64}$/.test(nativeState?.fontFeaturesRevision || ''))
      || (actualSdk['sdk-all.js'] === hashes.sdkContextualSpacing && actualSdk['sdk-all-min.js'] === hashes.sdkMinContextualSpacing && /^[a-f0-9]{64}$/.test(nativeState?.fontFeaturesRevision || ''))
      || (actualSdk['sdk-all.js'] === hashes.sdkDrawingGrid && actualSdk['sdk-all-min.js'] === hashes.sdkMinDrawingGrid && /^[a-f0-9]{64}$/.test(nativeState?.fontFeaturesRevision || ''))
      || ([hashes.sdkLastLineAdjustment, hashes.sdkLastLineTyping, hashes.sdkLastLineFlow, hashes.sdkStyleComposition, hashes.sdkViewportRender, hashes.sdkMacScroll, hashes.sdkMirrorMargins, hashes.sdkLastLineNotes, hashes.sdkLastLineNotesCombined, hashes.sdkComposerWidth, hashes.sdkCoeditingNotesAndStyles, hashes.sdkGlossaryProperties, hashes.sdkTableStyleWidth, hashes.sdkTableStylePages, hashes.sdkTableStyleGrid, hashes.sdkLastLineContent].includes(actualSdk['sdk-all.js']) && actualSdk['sdk-all-min.js'] === hashes.sdkMinLastLineAdjustment && /^[a-f0-9]{64}$/.test(nativeState?.fontFeaturesRevision || ''));
    const maintained = acceptedPair
      && nativeState?.enabled && !nativeState.installing && nativeState.version === version && Object.entries(actualSdk).every(([name, hash]) => nativeState.built[name] === hash);
    if (!stock && !maintained) throw new Error('Grade desativada: SDK incompatível.');
  } catch (error) {
    if (await restoreOwned(state)) {
      await atomicWrite(statePath, JSON.stringify({ ready: false, version, patched: state.patched }));
    }
    throw error;
  }
  const current = await readAssets(state);
  const { original, compressed } = await originalAssets(current);
  await writeFile(join(directory, 'controller.original.js'), original, { mode: 0o600 });
  await writeFile(join(directory, 'controller.original.js.gz'), compressed, { mode: 0o600 });
  const runtime = await bundleRuntime(root);
  const patched = Buffer.from(patchController(original.toString(), runtime));
  const patchedHash = digest(patched);
  const revision = patchedHash.slice(0, 16);
  const staging = await mkdtemp(join(tmpdir(), 'onlyoffice-grid-install-'));
  try {
    await atomicWrite(statePath, JSON.stringify({ ready: false, installing: true, version, patched: patchedHash, previousPatched: state?.patched }));
    await put(controller, operation === 'disable' ? original : patched, staging);
    await put(`${controller}.gz`, operation === 'disable' ? compressed : gzipSync(patched), staging);
    await flush(operation === 'disable' ? null : revision);
    await atomicWrite(statePath, JSON.stringify({ ready: operation !== 'disable', version, revision, patched: patchedHash }));
    console.log(operation === 'disable' ? 'Grade desativada e interface original restaurada.' : 'Grade instalada na aba Ver. Reabra o documento para carregar os controles.');
  } catch (error) {
    await put(controller, original, staging);
    await put(`${controller}.gz`, compressed, staging);
    await flush(null);
    await atomicWrite(statePath, JSON.stringify({ ready: false, version, patched: patchedHash }));
    throw error;
  } finally { await rm(staging, { recursive: true, force: true }); }
}

if ((process.argv[2] || 'status') === 'status') await run();
else {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const lock = join(layout.dataRoot, 'extensions-install.lock');
  let locked = false;
  for (let attempt = 0; attempt < 40 && !locked; attempt += 1) {
    try { await execute('/usr/bin/shlock', ['-p', String(process.pid), '-f', lock]); locked = true; }
    catch (error) { if (error.code !== 1) throw error; await new Promise(resolve => setTimeout(resolve, 200)); }
  }
  if (!locked) throw new Error('Outra instalação da grade está em andamento.');
  try { await run(); } finally { await rm(lock, { force: true }); }
}
