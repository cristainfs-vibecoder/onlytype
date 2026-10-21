import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, open, stat, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';

const execute = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const origin = 'http://127.0.0.1:4319';
async function health() {
  try {
    const response = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(1000) });
    return (await response.json()).app === 'onlyoffice-local-files';
  } catch { return false; }
}
const operation = process.argv[2] || 'start';
if (operation === 'start') {
  if (!await health()) {
    const binary = resolve(root, 'bin/onlyoffice-files');
    const source = resolve(root, 'native/Files.swift');
    const compiled = await stat(binary).catch(() => null);
    if (!compiled || compiled.mtimeMs < (await stat(source)).mtimeMs) {
      await mkdir(join(root, 'bin'), { recursive: true });
      await execute('/usr/bin/xcrun', ['swiftc', '-O', source, '-o', binary], { timeout: 120000 });
    }
    await mkdir(join(root, 'data'), { recursive: true, mode: 0o700 });
    const log = await open(join(root, 'data/server.log'), 'a', 0o600);
    const child = spawn(process.execPath, [resolve(root, 'server/main.mjs')], { cwd: root, detached: true, stdio: ['ignore', log.fd, log.fd] });
    child.unref();
    await log.close();
    for (let attempt = 0; attempt < 100 && !await health(); attempt += 1) await new Promise(resolve => setTimeout(resolve, 100));
    if (!await health()) throw new Error('A ponte não iniciou. Consulte data/server.log.');
  }
  console.log(`${origin}/`);
} else if (operation === 'stop') {
  if (await health()) {
    const { secret } = JSON.parse(await readFile(join(root, 'data/local.json'), 'utf8'));
    const response = await fetch(`${origin}/api/shutdown`, { method: 'POST', headers: { authorization: `Bearer ${secret}` } });
    if (!response.ok) throw new Error((await response.json()).message);
  }
} else if (operation === 'status') {
  console.log(await health() ? `Ponte ativa: ${origin}/` : 'Ponte parada');
} else { throw new Error('Use start, stop ou status.'); }
