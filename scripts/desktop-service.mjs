import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const run = promisify(execFile);
const defaults = {
  root: fileURLToPath(new URL('../', import.meta.url)),
  origin: 'http://127.0.0.1:4319',
  context: 'colima-onlyoffice', container: 'onlyoffice-local',
};

export async function startDesktop({ root = defaults.root } = {}) {
  await run(join(root, 'onlyoffice.command'), ['start'], { cwd: root, timeout: 900000, maxBuffer: 65536,
    env: { ...process.env, ONLYOFFICE_NODE: process.execPath } });
}

export async function stopDesktop(options = {}) {
  const { root, origin, context, container, execute = run } = { ...defaults, ...options };
  const { secret } = JSON.parse(await readFile(join(root, 'data/local.json'), 'utf8'));
  const response = await fetch(`${origin}/api/shutdown`, {
    method: 'POST', headers: { authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.message || 'O serviço recusou o encerramento.'), { code: result.error });
  if (result.stopped !== true) throw new Error('O serviço não confirmou o encerramento seguro.');
  try {
    // Let supervisord remove its PID/socket before Docker stops PID 1. A stale PID
    // can belong to another startup process and make the image skip its supervisor.
    await execute('docker', ['--context', context, 'exec', container, 'sh', '-ec',
      'supervisorctl shutdown; for attempt in $(seq 1 300); do test ! -e /var/run/supervisord.pid && exit 0; sleep 0.1; done; exit 1'],
    { timeout: 40000, maxBuffer: 65536 });
    await execute('docker', ['--context', context, 'stop', '--timeout', '60', container], { timeout: 90000, maxBuffer: 65536 });
  } catch (error) { throw Object.assign(new Error(error.message), { code: 'PARTIAL_STOP', bridgeStopped: true }); }
  // Colima is shared infrastructure. A container snapshot cannot safely authorize stopping it.
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const operation = process.argv[2];
    if (operation === 'start') { await startDesktop(); console.log(`${defaults.origin}/`); }
    else if (operation === 'stop') {
      const started = performance.now();
      while (true) {
        try { await stopDesktop(); break; }
        catch (error) {
          if (!['EDITOR_OPEN', 'EDITOR_FINISHING', 'FONT_SYNC_ACTIVE'].includes(error.code)) throw error;
          // Give our disconnect callback time to arrive. Other editors can keep the engine.
          const remaining = (error.code === 'EDITOR_OPEN' ? 2000 : 20000) - (performance.now() - started);
          if (remaining <= 0) throw error;
          await new Promise(resolve => setTimeout(resolve, Math.min(remaining, 750)));
        }
      }
    } else throw new Error('Use start ou stop.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
