import { homedir } from 'node:os';
import { layout } from '../server/paths.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const run = promisify(execFile);
const defaults = {
  root: fileURLToPath(new URL('../', import.meta.url)),
  origin: `http://localhost:${layout.bridgePort}`,
  context: layout.context, container: layout.container,
};

export async function startDesktop({ root = defaults.root } = {}) {
  if (layout.packaged) {
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (major !== 26 || minor < 7 || process.arch !== 'arm64') throw Error('Use macOS Apple Silicon e Node 26.7 ou superior na série 26.');
    const { migrateInstallation } = await import('./migrate-installation.mjs');
    const { prepareEngine } = await import('./prepare-engine.mjs');
    const { access } = await import('node:fs/promises');
    if (layout.flavor === 'production' && await access('/Applications/OnlyOffice/.env').then(() => true, () => false)) {
      const journal = await readFile(join(layout.dataRoot, '.migration-journal.json'), 'utf8').then(JSON.parse).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
      if (journal?.status !== 'complete') {
        const legacy = join(homedir(), 'Library/Mobile Documents/com~apple~CloudDocs/Documents/Pessoal/Modelos');
        const legacyTemplateFolder = await access(legacy).then(() => legacy, () => undefined);
        await migrateInstallation({ sourceRoot: '/Applications/OnlyOffice', targetDataRoot: layout.dataRoot, legacyTemplateFolder });
      }
    }
    const manifest = JSON.parse(await readFile(join(layout.engineAssetsRoot, 'engine-manifest.json'), 'utf8'));
    await prepareEngine({ layout, manifest });
    await run(process.execPath, [join(root, 'scripts/service.mjs'), 'start'], { cwd: layout.dataRoot, timeout: 240000, maxBuffer: 65536 });
    if (layout.flavor === 'production') {
      const { updateMcpEntry } = await import('./migrate-installation.mjs');
      await updateMcpEntry({ configurationPath: join(homedir(), '.codex/config.toml'), sourceRoot: '/Applications/OnlyOffice', codeRoot: layout.codeRoot, dataRoot: layout.dataRoot });
    }
    return;
  }
  await run(join(root, 'onlyoffice.command'), ['start'], { cwd: root, timeout: 900000, maxBuffer: 65536,
    env: { ...process.env, ONLYOFFICE_NODE: process.execPath } });
}

export async function stopDesktop(options = {}) {
  const { root, origin, context, container, execute = run, dataRoot = options.root ? join(options.root, 'data') : layout.dataRoot } = { ...defaults, ...options };
  const { secret } = JSON.parse(await readFile(join(dataRoot, 'local.json'), 'utf8'));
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
