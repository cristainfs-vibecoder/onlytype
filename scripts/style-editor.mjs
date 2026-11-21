import { layout, assertEngineRoot } from '../server/paths.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { patchView, patchController, patchDimensionPicker, hashes, version } from '../extensions/style-editor/menu-patch.mjs';
import { atomicWrite, readJSON } from '../server/files.mjs';
import { nativeFontPickerSupported } from '../extensions/style-editor/native-font-compat.mjs';
import { nativeCacheTag } from '../extensions/contextual-indent/cache-tag.mjs';

assertEngineRoot();
const execute = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const directory = join(layout.dataRoot, 'style-editor');
const statePath = join(directory, 'state.json');
const base = '/var/www/onlyoffice/documentserver/web-apps/apps/documenteditor/main/app';
const plugin = '/var/www/onlyoffice/documentserver/sdkjs-plugins/local-style-editor';
const paths = { view: `${base}/view/Toolbar.js`, controller: `${base}/controller/Toolbar.js`,
  picker: '/var/www/onlyoffice/documentserver/web-apps/apps/common/main/lib/component/DimensionPicker.js' };
const patches = { view: patchView, controller: patchController, picker: patchDimensionPicker };
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
async function docker(...args) { return execute('docker', ['--context', layout.context, ...args], { maxBuffer: 2097152, encoding: 'buffer', timeout: 5000 }); }
async function get(path) { return (await docker('exec', layout.container, 'cat', path)).stdout; }
async function put(path, bytes, staging) {
  const local = join(staging, 'asset');
  await writeFile(local, bytes, { mode: 0o600 });
  await docker('cp', local, `${layout.container}:${path}.local-style-new`);
  await docker('exec', layout.container, 'sh', '-c', 'chmod 644 "$1" && mv "$1" "$2"', 'install', `${path}.local-style-new`, path);
}
async function run() {
let state;
try { state = await readJSON(statePath); } catch (error) { if (error.code !== 'ENOENT') throw error; }
let operation = process.argv[2] || 'status';
if (operation === 'sync' && state?.installing) operation = 'disable';
if (operation === 'status') { console.log(JSON.stringify(state ? { ready: state.ready, enabled: state.enabled, documents: state.documents, version: state.version } : { ready: false, enabled: false })); }
else if (operation === 'sync' && !state?.ready) {}
else if (['enable', 'disable', 'sync'].includes(operation)) {
  const testIndex = process.argv.indexOf('--test');
  const documents = operation === 'sync' ? state.documents : testIndex >= 0 ? [process.argv[testIndex + 1]] : [];
  if (documents.some(id => !/^[a-f0-9-]{36}$/.test(id || ''))) throw new Error('Identificador de documento de teste inválido.');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await atomicWrite(statePath, JSON.stringify({ ...state, ready: false, enabled: false }));
  const currentVersion = (await docker('exec', layout.container, 'dpkg-query', '-W', '-f=${Version}', 'onlyoffice-documentserver')).stdout.toString().trim();
  if (currentVersion !== version) {
    throw new Error(`Extensão desativada: versão ${currentVersion} diferente de ${version}.`);
  }
  const originals = {};
  const patched = {};
  for (const [kind, path] of Object.entries(paths)) {
    const bytes = await get(path);
    const hash = digest(bytes);
    if (hash === hashes[kind]) originals[kind] = bytes;
    else if (state?.patched?.[kind] === hash || state?.previousPatched?.[kind] === hash) originals[kind] = await readFile(join(directory, `${kind}.original.js`));
    else throw new Error(`Interface ${kind} desconhecida. Nenhum arquivo será sobrescrito.`);
    if (digest(originals[kind]) !== hashes[kind]) throw new Error('Backup original incompatível.');
    patched[kind] = Buffer.from(patches[kind](originals[kind].toString()));
  }
  for (const [kind, path] of Object.entries(paths)) {
    await writeFile(join(directory, `${kind}.original.js`), originals[kind], { mode: 0o600 });
    try { await readFile(join(directory, `${kind}.original.js.gz`)); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await writeFile(join(directory, `${kind}.original.js.gz`), await get(`${path}.gz`), { mode: 0o600 });
    }
    if (digest(gunzipSync(await readFile(join(directory, `${kind}.original.js.gz`)))) !== hashes[kind]) throw new Error('Backup comprimido incompatível.');
  }
  const patchedHashes = Object.fromEntries(Object.entries(patched).map(([key, bytes]) => [key, digest(bytes)]));
  const fontRevision = (await get('/var/www/onlyoffice/documentserver/.mac-fonts-cache-revision').catch(() => get('/var/www/onlyoffice/documentserver/.mac-fonts-revision'))).toString().trim();
  if (!/^[a-f0-9]{64}(?:_web_[a-f0-9]{16})?$/.test(fontRevision)) throw new Error('Revisão do catálogo de fontes não identificada.');
  const gridState = await readJSON(join(layout.dataRoot, 'grid/state.json')).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  const headerState = await readJSON(join(layout.dataRoot, 'header/state.json')).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  const nativeState = await readJSON(join(layout.dataRoot, 'contextual-indent/state.json')).catch(error => { if (error.code !== 'ENOENT') throw error; return null; });
  const headerTag = (headerState?.ready ? `_header_${headerState.revision}` : '') + nativeCacheTag(nativeState);
  const cacheBase = fontRevision + (gridState?.ready && /^[a-f0-9]{16}$/.test(gridState.revision) ? `_grid_${gridState.revision}` : '');
  const staging = await mkdtemp(join(tmpdir(), 'onlyoffice-style-install-'));
  try {
    await atomicWrite(statePath, JSON.stringify({ ready: false, enabled: false, installing: true, version, patched: patchedHashes, previousPatched: state?.previousPatched || state?.patched }));
    if (operation !== 'disable') {
      await docker('exec', layout.container, 'mkdir', '-p', plugin);
      await docker('cp', `${join(root, 'extensions/style-editor/plugin')}/.`, `${layout.container}:${plugin}/`);
      await docker('exec', layout.container, 'find', plugin, '-type', 'f', '-name', '*.gz', '-delete');
      await docker('exec', layout.container, 'chmod', '-R', 'a+rX', plugin);
    }
    for (const [kind, path] of Object.entries(paths)) {
      const bytes = operation === 'disable' ? originals[kind] : patched[kind];
      await put(path, bytes, staging);
      await put(`${path}.gz`, operation === 'disable' ? await readFile(join(directory, `${kind}.original.js.gz`)) : gzipSync(bytes), staging);
    }
    let revision = state?.revision || 'disabled';
    if (operation !== 'disable') {
      const source = join(root, 'extensions/style-editor/plugin');
      const release = JSON.parse(await readFile(join(source, 'panel/current.json')));
      if (!/^[a-f0-9]{16}$/.test(release.revision) || release.url !== `panel-${release.revision}.html`) {
        throw new Error('Compile o ONLYOFFICE Advanced antes de instalar.');
      }
      const files = ['config.json', 'advanced.html', 'panel/current.json', release.url];
      const pluginAssets = await Promise.all(files.map(file => readFile(join(source, file))));
      revision = digest(Buffer.concat([...pluginAssets, patched.view, patched.controller, patched.picker])).slice(0, 16);
    }
    await docker('exec', layout.container, '/usr/bin/documentserver-flush-cache.sh', '--hash', (operation === 'disable' ? cacheBase : `${cacheBase}_style_${revision}`) + headerTag);
    await atomicWrite(statePath, JSON.stringify({ ready: operation !== 'disable', enabled: operation === 'disable' ? false : operation === 'sync' ? state.enabled : testIndex < 0,
      documents: operation === 'disable' ? [] : documents, version, revision, patched: patchedHashes,
      nativeFontPicker: operation !== 'disable' && await nativeFontPickerSupported(docker, layout.container) }));
    console.log(operation === 'disable' ? 'Interface original restaurada. Reabra a aba para remover a extensão.' : 'Extensão instalada. Reabra apenas o documento autorizado para carregar a interface.');
  } catch (error) {
    for (const [kind, path] of Object.entries(paths)) {
      await put(path, originals[kind], staging);
      await put(`${path}.gz`, await readFile(join(directory, `${kind}.original.js.gz`)), staging);
    }
    await docker('exec', layout.container, '/usr/bin/documentserver-flush-cache.sh', '--hash', cacheBase + headerTag);
    await atomicWrite(statePath, JSON.stringify({ ready: false, enabled: false, documents: [], version, patched: patchedHashes }));
    throw error;
  } finally { await rm(staging, { recursive: true, force: true }); }
} else { throw new Error('Use enable [--test ID], disable, sync ou status.'); }
}

if ((process.argv[2] || 'status') === 'status') await run();
else {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const lock = join(layout.dataRoot, 'extensions-install.lock');
  let locked = false;
  for (let attempt = 0; attempt < 40 && !locked; attempt += 1) {
    try { await execute('/usr/bin/shlock', ['-p', String(process.pid), '-f', lock]); locked = true; }
    catch (error) {
      if (error.code !== 1) throw error;
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  }
  if (!locked) throw new Error('Outra instalação de estilos está ativa. Tente novamente quando terminar.');
  try { await run(); }
  finally { await rm(lock, { force: true }); }
}
