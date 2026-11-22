import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink, lstat, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, resolve, relative } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import * as paths from '../server/paths.mjs';
import { buildDesktop } from '../scripts/desktop-bundle.mjs';
import { updateMcpEntry } from '../scripts/migrate-installation.mjs';
import { atomicWrite } from '../server/files.mjs';
import { createApp } from '../server/app.mjs';
const run = promisify(execFile);
const source = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
async function temporary(t) {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-pr41-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test('PR41 identity: desktop bundle follows the source test layout', async t => {
  const root = await temporary(t), output = join(root, 'test.app');
  await buildDesktop({ output, execute: async (command, args) => {
    if (command === '/usr/bin/xcrun') await writeFile(args[args.indexOf('-o') + 1], 'fixture');
    return { stdout: '' };
  } });
  const plist = await readFile(join(output, 'Contents/Info.plist'), 'utf8');
  assert.ok(plist.includes('<string>local.onlyoffice.desktop.test</string>'));
  assert.ok(plist.includes(`<string>http://localhost:${paths.layout.bridgePort}/</string>`));
  assert.ok(plist.includes(`<string>http://localhost:${paths.layout.enginePort}/</string>`));
});

test('PR41 identity: launchers and image validation consume the central layout', async () => {
  for (const file of ['scripts/open.mjs', 'scripts/new.mjs']) {
    const code = await source(file);
    assert.match(code, /layout.bridgeOrigin/);
    assert.match(code, /join\(layout.dataRoot, 'local.json'\)/);
  }
  for (const file of ['extensions/font-features/build-native.mjs', 'extensions/font-features/install.mjs', 'extensions/contextual-indent/install.mjs']) {
    assert.match(await source(file), /readEngineImage\(/);
  }
  assert.match(await source('scripts/build-native.mjs'), /layout.filesBundleId/);
});

test('PR41 guard: only the canonical unpackaged test root can touch the engine', () => {
  const options = { codeRoot: '/tmp/foreign/ONLYOFFICE-testes/app', flavor: 'test' };
  assert.equal(typeof paths.assertEngineRoot, 'function');
  assert.throws(() => paths.assertEngineRoot(paths.resolvePaths(options)), /instância/);
  assert.doesNotThrow(() => paths.assertEngineRoot(paths.resolvePaths({ ...options, codeRoot: '/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE-testes/app' })));
  assert.doesNotThrow(() => paths.assertEngineRoot(paths.resolvePaths(options), { testRoot: options.codeRoot }));
  assert.doesNotThrow(() => paths.assertEngineRoot(paths.resolvePaths({ codeRoot: '/Applications/OnlyOffice.app/Contents/Resources/app', flavor: 'production' })));
});

test('PR41 guard: every engine installer invokes the central guard before work', async () => {
  for (const file of ['extensions/contextual-indent/install.mjs', 'extensions/font-features/install.mjs', 'extensions/notes/install.mjs', 'extensions/glyph-phase/install.mjs', 'extensions/font-features/build-native.mjs', ...['style-editor', 'style-panel', 'grid', 'header', 'agent-plugin'].map(name => `scripts/${name}.mjs`)]) {
    assert.match(await source(file), /assertEngineRoot\(\)/, file);
  }
});

test('PR41 MCP: default origin passes the bridge Host check', async t => {
  const root = await temporary(t);
  const app = await createApp({ root, jwtSecret: 'fixture', secret: 'fixture' });
  await app.listen(0);
  t.after(async () => { app.agent.close(); app.server.closeAllConnections(); await new Promise(resolve => app.server.close(resolve)); });
  const code = await source('tools/onlyoffice-mcp/server.mjs');
  const expression = code.match(/const origin=(.*);/)[1];
  const origin = new Function('process', 'layout', `return ${expression}`)({ env: {} }, paths.layout);
  const response = await fetch(app.origin + '/api/health', { headers: { host: origin.hostname + ':' + app.server.address().port } });
  assert.equal(response.status, 200);
});

test('PR41 production: source checkout rejects production flavor including env override', async () => {
  assert.throws(() => paths.resolvePaths({ codeRoot: '/tmp/source', flavor: 'production', packaged: false }), /empacotad/i);
  await assert.rejects(run(process.execPath, ['--input-type=module', '-e', 'await import("./server/paths.mjs")'], { env: { ...process.env, ONLYOFFICE_FLAVOR: 'production' } }), /empacotad/i);
});

test('PR41 APFS: test data and cache guards ignore case', () => {
  for (const path of ['/applications/onlyoffice/DATA', '/Users/a/library/application support/ONLYOFFICE/sub', '/Users/a/LIBRARY/caches/onlyoffice']) {
    for (const key of ['dataRoot', 'cacheRoot']) assert.throws(() => paths.resolvePaths({ codeRoot: '/tmp/source', flavor: 'test', [key]: path }), /produção/);
  }
});

async function mcpFixture(t) {
  const root = await temporary(t), configurationPath = join(root, 'config.toml');
  const original = `[mcp_servers.onlyoffice]\nargs = ["${root}/tools/onlyoffice-mcp/server.mjs"]\n[mcp_servers.onlyoffice.env]\nONLYOFFICE_DATA = "${root}/data"\nONLYOFFICE_URL = "http://127.0.0.1:4319"\n`;
  await writeFile(configurationPath, original);
  return { configurationPath, sourceRoot: root, codeRoot: '/Applications/OnlyOffice.app/Contents/Resources/app', dataRoot: join(root, 'new-data'), original };
}

test('PR41 MCP migration: normalize legacy loopback URL including already migrated entry', async t => {
  const options = await mcpFixture(t);
  await updateMcpEntry(options);
  assert.match(await readFile(options.configurationPath, 'utf8'), /ONLYOFFICE_URL = "http:\/\/localhost:4319"/);
  await writeFile(options.configurationPath, (await readFile(options.configurationPath, 'utf8')).replace('localhost', '127.0.0.1'));
  assert.equal((await updateMcpEntry(options)).updated, true);
});

test('PR41 MCP migration: refuse symlinked configuration', async t => {
  const options = await mcpFixture(t), link = options.configurationPath + '.link';
  await symlink(options.configurationPath, link);
  await assert.rejects(updateMcpEntry({ ...options, configurationPath: link }), /link|simbólic/i);
  assert.equal((await lstat(link)).isSymbolicLink(), true);
  assert.equal(await readFile(options.configurationPath, 'utf8'), options.original);
});

for (const replacement of ['content', 'symlink']) test(`PR41 MCP migration: recheck ${replacement} after temporary write before rename`, async t => {
  const options = await mcpFixture(t);
  const concurrent = options.original + '# concurrent edit\n';
  await assert.rejects(updateMcpEntry({ ...options, write: (path, bytes, beforeRename) => atomicWrite(path, bytes, async () => {
    if (replacement === 'symlink') {
      await writeFile(path + '.other', concurrent);
      await rm(path);
      await symlink(path + '.other', path);
    } else await writeFile(path, concurrent);
    await beforeRename();
  }) }), /changed|link|simbólic/i);
  assert.equal(await readFile(options.configurationPath, 'utf8'), concurrent);
});

test('PR41 notes: invalid mode is rejected before reading state or touching the engine', async () => {
  const code = await source('extensions/notes/install.mjs');
  const start = code.indexOf('const mode=');
  const end = code.indexOf('let state=', start);
  assert.ok(end > start);
  const validate = new Function('process', 'join', 'directory', code.slice(start, end));
  assert.throws(() => validate({ argv: ['node', 'install', 'typo'] }, join, '/fixture'), /Use/);
  for (const mode of ['status', 'enable', 'disable', 'verify', 'sync']) assert.doesNotThrow(() => validate({ argv: ['node', 'install', mode] }, join, '/fixture'));
});

async function launcherFixture(t, flavor) {
  const base = await temporary(t), root = join(base, 'app'), dataRoot = join(base, 'data');
  await mkdir(root); await mkdir(dataRoot);
  const commands = join(root, 'commands');
  for (const directory of ['commands', 'server', 'scripts', 'data']) await mkdir(join(root, directory));
  await writeFile(join(root, 'server/paths.mjs'), await source('server/paths.mjs'));
  await writeFile(join(root, 'image.txt'), await source('image.txt'));
  if (flavor === 'production') await writeFile(join(root, 'packaging-layout.json'), JSON.stringify({ flavor, packaged: true }));
  await writeFile(join(root, 'scripts/service.mjs'), 'console.log("fixture service");');
  await writeFile(join(root, 'onlyoffice.command'), (await source('onlyoffice.command')).replace(/export PATH=.*/, `export PATH="${commands}:/usr/bin:/bin"`));
  await writeFile(join(commands, 'docker'), '#!/bin/sh\nprintf "%s\\n" "$*" >> "$FIXTURE_ROOT/docker.log"\ncase "$*" in *"container inspect"*) exit 1;; esac\n', { mode: 0o700 });
  await writeFile(join(commands, 'curl'), '#!/bin/sh\nprintf "%s\\n" "$*" >> "$FIXTURE_ROOT/curl.log"\necho true\n', { mode: 0o700 });
  const env = { ...process.env, FIXTURE_ROOT: root, ONLYOFFICE_TEST_ROOT: root, ONLYOFFICE_NODE: process.execPath,
    ONLYOFFICE_FLAVOR: flavor, ONLYOFFICE_DATA: dataRoot };
  const execute = (operation, extraEnv = {}) => run('/bin/zsh', [join(root, 'onlyoffice.command'), operation], { env: { ...env, ...extraEnv }, timeout: 10000 });
  return { root, dataRoot, execute };
}

for (const flavor of ['test', 'production']) test(`PR41 launcher: ${flavor} start and stop use only the resolved identity`, async t => {
  const { root, dataRoot, execute } = await launcherFixture(t, flavor);
  const layout = paths.resolvePaths({ codeRoot: root, flavor, packaged: flavor === 'production', dataRoot });
  const started = await execute('start');
  await execute('stop');
  const commands = await readFile(join(root, 'docker.log'), 'utf8');
  assert.ok(commands.includes(`--name ${layout.container} --restart`));
  assert.ok(commands.includes(`--publish 127.0.0.1:${layout.enginePort}:80`));
  for (const suffix of ['data', 'lib', 'db', 'logs']) assert.ok(commands.includes(`source=${layout.volumePrefix}-${suffix},`));
  assert.ok(commands.includes(`stop --timeout 60 ${layout.container}`));
  assert.ok(commands.includes(paths.readEngineImage(layout)));
  assert.ok(started.stdout.includes(layout.bridgeOrigin));
  assert.ok((await readFile(join(root, 'curl.log'), 'utf8')).includes(`127.0.0.1:${layout.enginePort}/healthcheck`));
});

for (const failure of ['missing layout', 'foreign root', 'runtime failure']) test(`PR41 launcher: ${failure} refuses before any container operation`, async t => {
  const { root, execute } = await launcherFixture(t, 'test');
  if (failure === 'missing layout') await rm(join(root, 'server/paths.mjs'));
  const env = failure === 'foreign root' ? { ONLYOFFICE_TEST_ROOT: join(root, 'other') } : failure === 'runtime failure' ? { ONLYOFFICE_NODE: '/usr/bin/false' } : {};
  await assert.rejects(execute('stop', env), /identidade/);
  await assert.rejects(readFile(join(root, 'docker.log')), { code: 'ENOENT' });
});

// These are isolated CLI fixtures. All process execution inside them is disabled.
async function installerFixture(t, entry) {
  const root = await temporary(t), copied = new Set();
  const repository = fileURLToPath(new URL('../', import.meta.url));
  async function copy(file) {
    if (copied.has(file)) return;
    copied.add(file);
    const code = await source(file);
    await mkdir(dirname(join(root, file)), { recursive: true });
    await writeFile(join(root, file), code);
    for (const match of code.matchAll(/from\s*['"](\.[^'"]+)['"]/g)) {
      await copy(relative(repository, resolve(repository, dirname(file), match[1])));
    }
  }
  await copy(entry);
  const preload = join(root, 'deny-process.mjs');
  await writeFile(preload, `import cp from 'node:child_process'; import {syncBuiltinESMExports} from 'node:module';
for (const name of ['execFile','exec','spawn','execSync','execFileSync','spawnSync']) cp[name] = () => { throw Error('Unexpected process execution'); };
syncBuiltinESMExports();`);
  return { root, execute: async (mode, allowed = false) => run(process.execPath, ['--import', preload, await realpath(join(root, entry)), mode], {
    env: { ...process.env, ONLYOFFICE_FLAVOR: 'test', ONLYOFFICE_TEST_ROOT: allowed ? root : join(root, 'different-root'), ONLYOFFICE_DATA: join(root, 'data') }, timeout: 10000,
  }) };
}

test('PR41 guard: isolated installer CLIs refuse foreign roots before process execution or journals', async t => {
  for (const entry of ['extensions/contextual-indent/install.mjs', 'extensions/font-features/install.mjs', 'extensions/notes/install.mjs', 'extensions/glyph-phase/install.mjs', 'extensions/font-features/build-native.mjs', ...['style-editor','style-panel','grid','header','agent-plugin'].map(name => `scripts/${name}.mjs`)]) {
    const { root, execute } = await installerFixture(t, entry);
    await assert.rejects(execute('enable'), /instância única de testes/);
    await assert.rejects(lstat(join(root, 'data')), { code: 'ENOENT' });
  }
});

test('PR41 notes: isolated CLI rejects unknown mode without process execution or state writes', async t => {
  const { root, execute } = await installerFixture(t, 'extensions/notes/install.mjs');
  await assert.rejects(execute('typo', true), /Use status, enable, disable, verify or sync/);
  await assert.rejects(lstat(join(root, 'data')), { code: 'ENOENT' });
});

test('PR41 identity: packaged desktop and helper identities also come from paths', async () => {
  const code = await source('scripts/build-installer.mjs');
  assert.match(code, /resolvePaths\(/);
  for (const field of ['desktopName', 'desktopBundleId', 'filesBundleId', 'bridgeOrigin', 'engineOrigin']) assert.ok(code.includes('identity.' + field), field);
  const production = paths.resolvePaths({ codeRoot: '/Applications/OnlyOffice.app/Contents/Resources/app', flavor: 'production' });
  assert.equal(production.desktopName, 'OnlyOffice');
  assert.equal(production.desktopBundleId, 'local.onlyoffice.desktop');
  assert.equal(production.filesBundleId, 'local.onlyoffice.files');
  assert.equal(production.bridgeOrigin, 'http://localhost:4319');
  assert.equal(production.engineOrigin, 'http://localhost:80');
});

test('production packages use the production application icon', async () => {
  const source = await readFile(new URL('../scripts/build-installer.mjs', import.meta.url), 'utf8');
  assert.match(source, /flavor === 'production' \? 'native\/AppIcon-production\.icns' : 'native\/AppIcon\.icns'/);
});
