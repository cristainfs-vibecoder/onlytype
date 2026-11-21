import { layout } from '../server/paths.mjs';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, open, stat, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';

const execute = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const origin = `http://localhost:${layout.bridgePort}`;
async function health() {
  try {
    const response = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(1000) });
    return (await response.json()).app === layout.healthIdentity;
  } catch { return false; }
}
async function startBridge() {
  if (await health()) return;
  await mkdir(join(layout.dataRoot), { recursive: true, mode: 0o700 });
  const lock = join(layout.dataRoot, 'service-start.lock');
  const deadline = Date.now() + 180000;
  let locked = false;
  while (!locked && Date.now() < deadline) {
    if (await health()) return;
    try { await execute('/usr/bin/shlock', ['-p', String(process.pid), '-f', lock]); locked = true; }
    catch (error) {
      if (error.code !== 1) throw error;
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  }
  if (!locked) throw new Error('Outra inicialização da ponte ainda está em andamento. Tente novamente.');
  try {
  if (!await health()) {
    if (layout.packaged) {
      for (const helper of ['onlyoffice-files', 'ONLYOFFICE Files.app/Contents/MacOS/onlyoffice-files']) {
        if (!(await stat(join(layout.helpersRoot, helper))).isFile()) throw Error('Helper empacotado ausente.');
      }
    } else {
    const binary = resolve(root, 'bin/onlyoffice-files');
    const source = resolve(root, 'native/Files.swift');
    const compiled = await stat(binary).catch(() => null);
    const bundled = await stat(resolve(root, 'bin/ONLYOFFICE Files.app/Contents/MacOS/onlyoffice-files')).catch(() => null);
    const manifest = await stat(resolve(root, 'bin/ONLYOFFICE Files.app/Contents/Info.plist')).catch(() => null);
    const builder = resolve(root, 'scripts/build-native.mjs');
    const revision = Math.max((await stat(source)).mtimeMs, (await stat(builder)).mtimeMs);
    if (!compiled || !bundled || !manifest || Math.min(compiled.mtimeMs, bundled.mtimeMs, manifest.mtimeMs) < revision) {
      await execute(process.execPath, [builder], { timeout: 120000 });
    }
    }
    await mkdir(join(layout.dataRoot), { recursive: true, mode: 0o700 });
    const log = await open(join(layout.dataRoot, 'server.log'), 'a', 0o600);
    const child = spawn(process.execPath, [resolve(root, 'server/main.mjs')], { cwd: root, detached: true, stdio: ['ignore', log.fd, log.fd] });
    child.unref();
    await log.close();
    let exited = false;
    child.once('exit', () => { exited = true; });
    const readyDeadline = Date.now() + 180000;
    while (!await health() && !exited && Date.now() < readyDeadline) await new Promise(resolve => setTimeout(resolve, 200));
    if (!await health()) throw new Error('A ponte não iniciou. Consulte data/server.log.');
  }
  } finally { await rm(lock, { force: true }); }
}
const operation = process.argv[2] || 'start';
if (operation === 'start') {
  await startBridge();
  console.log(`${origin}/`);
} else if (operation === 'stop') {
  if (await health()) {
    const { secret } = JSON.parse(await readFile(join(layout.dataRoot, 'local.json'), 'utf8'));
    const response = await fetch(`${origin}/api/shutdown`, { method: 'POST', headers: { authorization: `Bearer ${secret}` } });
    if (!response.ok) throw new Error((await response.json()).message);
  }
} else if (operation === 'status') {
  console.log(await health() ? `Ponte ativa: ${origin}/` : 'Ponte parada');
} else { throw new Error('Use start, stop ou status.'); }
