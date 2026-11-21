import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { sha256 } from './release-manifest.mjs';
import { atomicWrite } from '../server/files.mjs';
import { assertIdle } from './migrate-installation.mjs';

const run = promisify(execFile);
export function validateExistingEngine({ existing, layout, manifest, jwt }) {
  if (![manifest.imageId, ...(manifest.legacyImageIds || [])].includes(existing.Image)) throw Error('Unknown engine image; no replacement.');
  const bindings = existing.HostConfig?.PortBindings?.['80/tcp'];
  if (!bindings?.some(b => b.HostIp === '127.0.0.1' && b.HostPort === String(layout.enginePort))) throw Error('Foreign engine port binding.');
  const expected = [['data', '/var/www/onlyoffice/Data'], ['lib', '/var/lib/onlyoffice'], ['db', '/var/lib/postgresql'], ['logs', '/var/log/onlyoffice']];
  if (!Array.isArray(existing.Mounts) || expected.some(([suffix, destination]) => existing.Mounts.filter(m => m.Type === 'volume' && m.Name === `${layout.volumePrefix}-${suffix}` && m.Destination === destination && m.RW === true).length !== 1) ||
      existing.Mounts.some(m => m.Type !== 'volume' || !expected.some(([suffix, destination]) => m.Name === `${layout.volumePrefix}-${suffix}` && m.Destination === destination) && m.Destination !== '/usr/share/fonts/truetype/custom')) throw Error('Foreign engine storage; preserve existing resources.');
  if (!jwt || !existing.Config?.Env?.includes('JWT_SECRET=' + jwt)) throw Error('Existing credentials mismatch; no regeneration.');
}
export async function prepareEngine({ layout, manifest, execute = run, architecture = process.arch, nodeVersion = process.versions.node }) {
  const [major, minor] = nodeVersion.split('.').map(Number);
  if (architecture !== 'arm64' || major !== 26 || minor < 7) throw Error('Use macOS Apple Silicon e Node 26.7 ou superior na série 26.');
  if (basename(manifest.archive) !== manifest.archive || !/^[a-f0-9]{64}$/.test(manifest.archiveSha256)) throw Error('Invalid engine manifest.');
  const release = JSON.parse(await readFile(join(layout.engineAssetsRoot, '..', 'production-manifest.json'), 'utf8'));
  if (!Array.isArray(release?.files) || release.files.some(file => !file || typeof file.path !== 'string' || !/^[a-f0-9]{64}$/.test(file.sha256))) throw Error('Invalid production manifest.');
  const entries = release.files.filter(file => file.path.startsWith('extensions/') || ['scripts/agent-plugin.mjs', 'scripts/style-editor.mjs', 'scripts/style-panel.mjs', 'scripts/grid.mjs', 'scripts/header.mjs'].includes(file.path)).map(file => [file.path, file.sha256]);
  const assets = createHash('sha256').update(JSON.stringify(entries)).digest('hex');
  const archive = join(layout.engineAssetsRoot, manifest.archive);
  // Check every external dependency before creating profiles, secrets or services.
  for (const [command, args] of [['docker', ['--version']], ['colima', ['version']], ['limactl', ['--version']]]) await execute(command, args, { timeout: 15000, maxBuffer: 65536 });
  await mkdir(layout.dataRoot, { recursive: true, mode: 0o700 });
  await mkdir(join(layout.dataRoot, 'sessions'), { recursive: true, mode: 0o700 });
  const lock = join(layout.dataRoot, 'engine-prepare.lock');
  await execute('/usr/bin/shlock', ['-p', String(process.pid), '-f', lock], { timeout: 10000, maxBuffer: 65536 });
  const docker = (...args) => execute('docker', ['--context', layout.context, ...args], { timeout: 600000, maxBuffer: 65536 });
  const script = async (name, mode) => {
    const result = await execute(process.execPath, [join(layout.codeRoot, name), mode], { timeout: 180000, maxBuffer: 65536, env: { ...process.env, ONLYOFFICE_FLAVOR: layout.flavor, ONLYOFFICE_DATA: layout.dataRoot, ONLYOFFICE_VOLUME_PREFIX: layout.volumePrefix } });
    return result.stdout;
  };
  const verifyContext = async ({ allowMissing = false } = {}) => {
    let contexts;
    try { contexts = JSON.parse((await execute('docker', ['context', 'inspect', layout.context], { timeout: 15000, maxBuffer: 65536 })).stdout); }
    catch (error) { if (allowMissing && error.code === 1 && /context.*(?:not found|does not exist)/i.test(error.stderr || '')) return false; throw error; }
    if (contexts.length !== 1 || contexts[0].Name !== layout.context || contexts[0].Endpoints?.docker?.Host !== layout.dockerEndpoint) throw Error('Foreign Docker context endpoint; preparation refused.');
    return true;
  };
  const assertEnginePortFree = async () => {
    try {
      const result = await execute('/usr/sbin/lsof', ['-t', `-iTCP:${layout.enginePort}`, '-sTCP:LISTEN'], { timeout: 10000, maxBuffer: 65536 });
      if (String(result.stdout).trim()) throw Error('Engine port occupied; no resources changed.');
    } catch (error) { if (error.code !== 1) throw error; }
  };
  try {
    const contextExists = await verifyContext({ allowMissing: true });
    let info;
    try { if (!contextExists) throw Error('Context not yet created.'); info = await docker('info', '--format', '{{.Architecture}}'); }
    catch {
      await execute('colima', ['start', '--profile', 'onlyoffice', '--activate=false', '--ssh-config=false'], { timeout: 600000, maxBuffer: 65536 });
      await verifyContext();
      info = await docker('info', '--format', '{{.Architecture}}');
    }
    if (!['arm64', 'aarch64'].includes(info.stdout.trim())) throw Error('Docker daemon architecture must be arm64.');
    const journalPath = join(layout.dataRoot, 'engine-preparation.json');
    let journal = await readFile(journalPath, 'utf8').then(JSON.parse).catch(e => { if (e.code === 'ENOENT') return null; throw e; });
    if (journal && (journal.imageId !== manifest.imageId || journal.flavor !== layout.flavor || !Array.isArray(journal.completed))) throw Error('Foreign engine preparation journal.');
    let existing;
    try { existing = JSON.parse((await docker('container', 'inspect', layout.container)).stdout)[0]; }
    catch (error) { if (error.code !== 1 || !/no such (?:container|object)/i.test(error.stderr || '')) throw error; }
    const envPath = join(layout.dataRoot, '.env');
    let environment = await readFile(envPath, 'utf8').catch(e => { if (e.code === 'ENOENT') return null; throw e; });
    let jwt = environment?.split('\n').find(line => line.startsWith('JWT_SECRET='))?.slice(11);
    if (existing) {
      validateExistingEngine({ existing, layout, manifest, jwt });
      if (!existing.State.Running) { await assertEnginePortFree(); await docker('start', layout.container); }
    } else {
      await assertIdle(layout.dataRoot, { execute, bridgePort: layout.bridgePort });
      await assertEnginePortFree();
      let image;
      try { image = JSON.parse((await docker('image', 'inspect', manifest.imageId)).stdout)[0]; }
      catch (error) {
        if (error.code !== 1 || !/no such image/i.test(error.stderr || '')) throw error;
        if (await sha256(archive) !== manifest.archiveSha256) throw Error('Offline engine hash mismatch.');
        await docker('load', '--input', archive);
        image = JSON.parse((await docker('image', 'inspect', manifest.imageId)).stdout)[0];
      }
      if (image.Id !== manifest.imageId || image.Architecture !== 'arm64') throw Error('Divergent engine image.');
      // Unknown pre-existing volumes can contain a different installation. Never attach them.
      for (const suffix of ['data', 'lib', 'db', 'logs']) {
        try { await docker('volume', 'inspect', `${layout.volumePrefix}-${suffix}`); throw Error('Existing engine volume without its container; manual recovery required.'); }
        catch (error) { if (error.code !== 1 || !/no such volume/i.test(error.stderr || '')) throw error; }
      }
      if (!environment) {
        jwt = randomBytes(32).toString('hex'); environment = `JWT_SECRET=${jwt}\n`;
        await writeFile(envPath, environment, { flag: 'wx', mode: 0o600 });
      }
      if (!jwt) throw Error('Invalid existing credentials; no overwrite.');
      if (!journal) { journal = { imageId: manifest.imageId, flavor: layout.flavor, completed: [], ready: false, assets }; await atomicWrite(journalPath, JSON.stringify(journal)); }
      await docker('run', '--detach', '--name', layout.container, '--restart', 'unless-stopped', '--platform', 'linux/arm64',
        '--publish', `127.0.0.1:${layout.enginePort}:80`, '--env-file', envPath, '--env', 'JWT_ENABLED=true', '--env', 'EXAMPLE_ENABLED=false', '--env', 'GENERATE_FONTS=false',
        ...[['data', '/var/www/onlyoffice/Data'], ['lib', '/var/lib/onlyoffice'], ['db', '/var/lib/postgresql'], ['logs', '/var/log/onlyoffice']].flatMap(([suffix, target]) => ['--mount', `type=volume,source=${layout.volumePrefix}-${suffix},target=${target}`]),
        '--label', 'local.onlyoffice.installer=personal', '--log-opt', 'max-size=10m', '--log-opt', 'max-file=3', manifest.imageId);
    }
    const deadline = Date.now() + 600000;
    while (true) {
      try {
        if ((await docker('exec', layout.container, 'curl', '-fs', 'http://127.0.0.1/healthcheck')).stdout.trim() === 'true') {
          await docker('exec', layout.container, 'sh', '-ec', 'test -s /var/www/onlyoffice/documentserver/sdkjs/word/sdk-all.js.gz && test -s /var/www/onlyoffice/documentserver/sdkjs/word/sdk-all-min.js.gz && ! pgrep -f "^(/bin/(ba)?sh )?/usr/bin/documentserver-(generate-allfonts|static-gzip)( |$)" >/dev/null');
          break;
        }
      } catch { /* wait for this selected engine */ }
      if (Date.now() > deadline) throw Error('Engine did not become ready.');
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    if ((await docker('exec', layout.container, 'dpkg-query', '-W', '-f=${Version}', 'onlyoffice-documentserver')).stdout.trim() !== manifest.engineVersion) throw Error('Unknown engine version.');
    if (!existing || journal && !journal.ready) {
      // The existing macOS font catalog mechanism populates user-owned resources only.
      const steps = [['scripts/prepare-fonts.mjs', 'sync'], ['extensions/contextual-indent/install.mjs', 'enable'], ['extensions/font-features/install.mjs', 'enable'],
        ['scripts/agent-plugin.mjs', 'enable'], ['scripts/style-editor.mjs', 'enable'], ['scripts/style-panel.mjs', 'enable'], ['scripts/grid.mjs', 'enable'], ['scripts/header.mjs', 'enable'], ['extensions/notes/install.mjs', 'enable']];
      for (const [name, mode] of steps) {
        if (journal.completed.includes(name)) continue;
        if (journal.activeStep === name && name !== 'scripts/prepare-fonts.mjs') await script(name, 'sync');
        journal.activeStep = name; await atomicWrite(journalPath, JSON.stringify(journal));
        await script(name, mode);
        journal.completed.push(name); delete journal.activeStep; await atomicWrite(journalPath, JSON.stringify(journal));
      }
    }
    if (existing && journal?.assets !== assets) {
      // Also covers a preparation interrupted under an older release: its finished steps hold older assets.
      await assertIdle(layout.dataRoot, { execute, bridgePort: layout.bridgePort });
      if (JSON.parse(await script('extensions/font-features/install.mjs', 'status')).enabled === true) await script('extensions/font-features/install.mjs', 'enable');
      for (const name of ['scripts/agent-plugin.mjs', 'scripts/style-editor.mjs', 'scripts/style-panel.mjs', 'scripts/grid.mjs', 'scripts/header.mjs', 'extensions/notes/install.mjs']) await script(name, 'sync');
      if (!journal) journal = { imageId: manifest.imageId, flavor: layout.flavor, completed: [], ready: true };
    }
    for (const name of ['extensions/font-features/install.mjs', 'extensions/contextual-indent/install.mjs', 'extensions/notes/install.mjs']) {
      const verified = JSON.parse(await script(name, 'verify'));
      if (!verified.verified || verified.recoveryRequired) throw Error('Engine assets require recovery.');
    }
    if (journal) await atomicWrite(journalPath, JSON.stringify({ ...journal, ready: true, assets }));
    return { ready: true, reused: Boolean(existing), engineRevision: manifest.engineVersion };
  } finally { await rm(lock, { force: true }); }
}
