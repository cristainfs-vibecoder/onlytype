import { layout, assertEngineRoot } from '../server/paths.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { patchHeader, hashes, version } from '../extensions/header/patch.mjs';
import { atomicWrite, readJSON } from '../server/files.mjs';
import { nativeCacheTag } from '../extensions/contextual-indent/cache-tag.mjs';

assertEngineRoot();
const execute = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const directory = join(layout.dataRoot, 'header');
const statePath = join(directory, 'state.json');
const base = '/var/www/onlyoffice/documentserver';
const editor = `${base}/web-apps/apps/documenteditor/main/index.html`;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const optionalJSON = path => readJSON(path).catch(error => { if (error.code !== 'ENOENT') throw error; return null; });
const docker = (...args) => execute('docker', ['--context', layout.context, ...args], { encoding: 'buffer', maxBuffer: 2097152, timeout: 5000 });
const get = async path => (await docker('exec', layout.container, 'cat', path)).stdout;
async function put(path, bytes, staging) {
  const file = join(staging, 'asset');
  await writeFile(file, bytes, { mode: 0o600 });
  await docker('cp', file, `${layout.container}:${path}.local-header-new`);
  await docker('exec', layout.container, 'sh', '-c', 'chmod 644 "$1" && mv "$1" "$2"', 'install', `${path}.local-header-new`, path);
}
async function flush(revision) {
  const fonts = (await get(`${base}/.mac-fonts-cache-revision`).catch(() => get(`${base}/.mac-fonts-revision`))).toString().trim();
  if (!/^[a-f0-9]{64}(?:_web_[a-f0-9]{16})?$/.test(fonts)) throw new Error('Revisão das fontes não identificada.');
  const styles = await optionalJSON(join(layout.dataRoot, 'style-editor/state.json'));
  const grid = await optionalJSON(join(layout.dataRoot, 'grid/state.json'));
  const nativeState = await optionalJSON(join(layout.dataRoot, 'contextual-indent/state.json'));
  const tag = fonts + (grid?.ready ? `_grid_${grid.revision}` : '') + (styles?.ready ? `_style_${styles.revision}` : '') + (revision ? `_header_${revision}` : '');
  await docker('exec', layout.container, '/usr/bin/documentserver-flush-cache.sh', '--hash', tag + nativeCacheTag(nativeState));
}

async function readAssets(state) {
  const [plain, compressed] = await Promise.all([get(editor), get(`${editor}.gz`)]);
  const plainHash = digest(plain);
  let compressedHash;
  try { compressedHash = digest(gunzipSync(compressed)); }
  catch { throw new Error('Interface desconhecida: gzip inválido. Nenhum arquivo será sobrescrito.'); }
  const accepted = [hashes.html, state?.patched, state?.previousPatched];
  if (!accepted.includes(plainHash) || !accepted.includes(compressedHash)) {
    throw new Error('Interface desconhecida. Nenhum arquivo será sobrescrito.');
  }
  return { plain, compressed, plainHash, compressedHash };
}

async function originalAssets(live) {
  const original = live.plainHash === hashes.html ? live.plain
    : live.compressedHash === hashes.html ? gunzipSync(live.compressed)
    : await readFile(join(directory, 'index.original.html'));
  const compressed = live.compressedHash === hashes.html ? live.compressed
    : await readFile(join(directory, 'index.original.html.gz'));
  if (digest(original) !== hashes.html || digest(gunzipSync(compressed)) !== hashes.html) {
    throw new Error('Backup original incompatível; restauração recusada.');
  }
  return { original, compressed };
}

async function restoreOwned(state) {
  if (!state) return false;
  const live = await readAssets(state);
  if (live.plainHash === hashes.html && live.compressedHash === hashes.html) {
    if (state.patched || state.previousPatched) await flush(null);
    return true;
  }
  const { original, compressed } = await originalAssets(live);
  const staging = await mkdtemp(join(tmpdir(), 'onlyoffice-header-restore-'));
  try {
    await put(editor, original, staging);
    await put(`${editor}.gz`, compressed, staging);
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
    if (installed !== version) throw new Error(`Cabeçalho desativado: versão incompatível (${installed}).`);
    const hash = (await docker('exec', layout.container, 'sha256sum', `${base}/web-apps/apps/common/main/lib/view/Header.js`)).stdout.toString().split(/\s/)[0];
    if (hash !== hashes.header) throw new Error('Cabeçalho desativado: interface incompatível.');
  } catch (error) {
    if (await restoreOwned(state)) {
      await atomicWrite(statePath, JSON.stringify({ ready: false, version, patched: state.patched }));
    }
    throw error;
  }
  const current = await readAssets(state);
  const { original, compressed } = await originalAssets(current);
  await writeFile(join(directory, 'index.original.html'), original, { mode: 0o600 });
  await writeFile(join(directory, 'index.original.html.gz'), compressed, { mode: 0o600 });
  const patched = Buffer.from(patchHeader(original.toString()));
  const patchedHash = digest(patched);
  const revision = patchedHash.slice(0, 16);
  const staging = await mkdtemp(join(tmpdir(), 'onlyoffice-header-install-'));
  try {
    await atomicWrite(statePath, JSON.stringify({ ready: false, installing: true, version, patched: patchedHash, previousPatched: state?.patched }));
    await put(editor, operation === 'disable' ? original : patched, staging);
    await put(`${editor}.gz`, operation === 'disable' ? compressed : gzipSync(patched), staging);
    await flush(operation === 'disable' ? null : revision);
    await atomicWrite(statePath, JSON.stringify({ ready: operation !== 'disable', version, revision, patched: patchedHash }));
    console.log(operation === 'disable' ? 'Cabeçalho original restaurado.' : 'Cabeçalho simplificado instalado. Reabra o documento para carregar a interface.');
  } catch (error) {
    await put(editor, original, staging);
    await put(`${editor}.gz`, compressed, staging);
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
  if (!locked) throw new Error('Outra instalação da interface está em andamento.');
  try { await run(); } finally { await rm(lock, { force: true }); }
}
