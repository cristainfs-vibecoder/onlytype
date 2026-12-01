import { homedir } from 'node:os';
import { acquireProcessLock } from './process-lock.mjs';
import { desktopPaths } from './paths.mjs';
import { composeLayer, applyLayer } from './layer.mjs';
import { adhocSign, verifySignature, assertAppClosed, noLinks } from './platform.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, realpath, lstat, chmod, stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { applyFiles, restoreFiles, verifyFiles, optional, digest, withLayerRollback } from './files.mjs';
import { restoreNative, verifyNative } from './native-layer.mjs';
import { isolateInfo } from './identity.mjs';
import { agentLayer } from './agent-layer.mjs';
import { desktopConfig } from './agent-config.mjs';
import { AGENT_GUID } from '../shared/agent-contract.mjs';

const run = promisify(execFile);
const pin = JSON.parse(await readFile(new URL('./manifest.json', import.meta.url)));
const [mode, target] = process.argv.slice(2);
if (!['apply', 'verify', 'restore'].includes(mode) || !target?.endsWith('.app')) throw Error('Usage: node desktop/apply.mjs apply|verify|restore /path/ONLYOFFICE.app');
const app = await realpath(target);
if (!process.env.ONLYOFFICE_TEST_ROOT) throw Error('Set ONLYOFFICE_TEST_ROOT to the authorized isolated test area');
const allowedRoot = await realpath(process.env.ONLYOFFICE_TEST_ROOT);
// This is an authorization boundary, not a default configuration path.
const authorizedRoot = desktopPaths({ root: join(homedir(), 'Developer/Aplicativos/ONLYOFFICE-testes') }).test;
if (allowedRoot !== await realpath(authorizedRoot)) throw Error('Only the isolated desktop-test area is authorized');
if (!app.startsWith(allowedRoot + '/') || app !== resolve(target) || (await lstat(target)).isSymbolicLink()) throw Error('Only the isolated desktop-test area is authorized');
await assertAppClosed(app);
const info = join(app, 'Contents/Info.plist');
const originalInfo = await readFile(join(dirname(app), 'official-Info.plist'));
const isolatedInfo = isolateInfo(originalInfo, pin);
const currentInfo = await readFile(info);
if (![digest(originalInfo), digest(isolatedInfo)].includes(digest(currentInfo))) throw Error('Unknown application version or identity');
const backup = app + '.retail-layer';
const nativeBackup = app + '.retail-native';
const build = desktopPaths({ root: dirname(allowedRoot) }).build;
const nativeRoot = process.env.ONLYOFFICE_NATIVE_PAYLOAD || join(build, 'out-patched');
const agentBackup = app + '.retail-agent';
const agentConfigPath = join(app, 'Contents/Resources/editors/sdkjs-plugins', AGENT_GUID.replace(/^asc\./, ''), 'config.js');
for (const path of [backup, agentBackup, nativeBackup]) await noLinks(path);
const releaseLock = await acquireProcessLock(backup + '.lock');
const sign = async () => { await adhocSign(app); await verifySignature(app); };
try {
  if (mode === 'verify') {
    if (digest(currentInfo) !== digest(isolatedInfo)) throw Error('Test identity is not installed');
    await verifyFiles(app, backup);
    await verifyNative(app, nativeBackup);
    if (await optional(join(agentBackup, 'state.json'))) {
      await verifyFiles(app, agentBackup);
      if ((await stat(agentConfigPath)).mode & 0o077) throw Error('Bundled agent credential must be private');
    }
    await verifySignature(app);
    for (const key of ['SUEnableAutomaticChecks', 'SUAutomaticallyUpdate']) {
      if ((await run('defaults', ['read', pin.testBundleId, key])).stdout.trim() !== '0') throw Error('Sparkle preference changed: ' + key);
    }
  } else if (mode === 'restore') {
    if (await optional(join(nativeBackup, 'state.json'))) await restoreNative(app, nativeBackup, pin);
    if (await optional(join(agentBackup, 'state.json'))) await restoreFiles(app, agentBackup);
    await restoreFiles(app, backup);
    await writeFile(info, originalInfo);
    await sign();
    console.log('Restored official resource bytes and bundle identity. Do not launch the restored test copy: run apply first to isolate its profile.');
  } else {
    await verifySignature(app);
    const journal = await optional(join(backup, 'state.json'));
    const state = journal ? JSON.parse(journal) : null;
    const originalRead = async path => state?.files[path]?.original ? readFile(join(backup, 'originals', path)) : readFile(join(app, path));
    const layer = await composeLayer({ app, pin, sdk: join(build, 'sdk-desktop-output'), originalRead });
    const { desired } = layer;
    const agentDesired = await agentLayer(desktopConfig({ ...process.env, ONLYOFFICE_DESKTOP_APP: app, ONLYOFFICE_DATA: join(allowedRoot, 'bridge-data') }));
    await withLayerRollback(app,[backup,nativeBackup,agentBackup],[...Object.keys(desired),...pin.native.files.map(e=>e.path),...Object.keys(agentDesired),'Contents/Info.plist','Contents/MacOS/ONLYOFFICE','Contents/_CodeSignature/CodeResources'],async()=>{
      await applyLayer({ app, backup, nativeBackup, nativeRoot, pin, layer, upgrade: true });
      await applyFiles(app, agentBackup, Object.fromEntries(Object.keys(agentDesired).map(name => [name, null])), agentDesired, { upgrade: true });
      await chmod(agentConfigPath, 0o600);
      await writeFile(info, isolatedInfo);
      await sign();
    });
    // macOS owns locale/theme and Sparkle. Never address the production domain.
    for (const [key, type, value] of [
      ['asc_user_ui_lang', '-string', 'pt-BR'],
      ['asc_user_ui_theme', '-string', 'theme-dark'],
    ]) {
      const existing = await run('defaults', ['read', pin.testBundleId, key]).then(() => true, error => { if (error.code !== 1) throw error; return false; });
      if (!existing) await run('defaults', ['write', pin.testBundleId, key, type, value]);
    }
    await run('defaults', ['write', pin.testBundleId, 'moveToApplicationsFolderAlertSuppress', '-bool', 'true']);
    for (const key of ['SUEnableAutomaticChecks', 'SUAutomaticallyUpdate']) await run('defaults', ['write', pin.testBundleId, key, '-bool', 'false']);
  }
  console.log(JSON.stringify({ mode, app, verified: true }));
} finally { await releaseLock(); }
