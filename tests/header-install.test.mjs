import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, mkdir, readFile, writeFile, cp, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';

const execute = promisify(execFile);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const native = '/var/www/onlyoffice/documentserver/';
async function fixture(context) {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-header-install-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  for (const path of ['scripts/header.mjs', 'extensions/contextual-indent/cache-tag.mjs', 'server/files.mjs', 'server/paths.mjs', 'extensions/header/patch.mjs']) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await cp(new URL(`../${path}`, import.meta.url), join(root, path));
  }
  const { hashes } = await import('../extensions/header/patch.mjs');
  const sources = { html: '<html><head></head><body>native editor</body></html>', header: 'native header markup' };
  const paths = { html: native + 'web-apps/apps/documenteditor/main/index.html', header: native + 'web-apps/apps/common/main/lib/view/Header.js' };
  let patch = await readFile(join(root, 'extensions/header/patch.mjs'), 'utf8');
  for (const key of Object.keys(sources)) patch = patch.replace(hashes[key], digest(sources[key]));
  await writeFile(join(root, 'extensions/header/patch.mjs'), patch);
  const asset = key => join(root, 'engine', paths[key]);
  const restore = async () => {
    for (const key of Object.keys(sources)) {
      await mkdir(dirname(asset(key)), { recursive: true });
      await writeFile(asset(key), sources[key]);
      await writeFile(asset(key) + '.gz', gzipSync(sources[key]));
    }
  };
  await restore();
  await mkdir(join(root, 'fake-bin'));
  await writeFile(join(root, 'fake-bin/docker'), `#!${process.execPath}
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, cpSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
const root = process.env.HEADER_TEST_ROOT;
const args = process.argv.slice(4);
const local = path => join(root, 'engine', path);
if(args[2] === 'dpkg-query' && process.env.HEADER_TEST_ROLE) {
  appendFileSync(join(root, 'sequence'), process.env.HEADER_TEST_ROLE + ':preflight\\n');
  if(process.env.HEADER_TEST_DELAY) {
    writeFileSync(join(root, 'delay-started'), '1');
    await new Promise(resolve => setTimeout(resolve, Number(process.env.HEADER_TEST_DELAY)));
  }
}
if(args[0] === 'cp') {
  const destination = local(args[2].replace('onlyoffice-desktop-test:', ''));
  mkdirSync(dirname(destination), {recursive:true});
  if(args[1].endsWith('/.')) cpSync(args[1], destination, {recursive:true});
  else copyFileSync(args[1], destination);
} else if(args[2] === 'dpkg-query') process.stdout.write(process.env.HEADER_TEST_VERSION || '10.0.0-169');
else if(args[2] === 'sha256sum') {
  const { createHash } = await import('node:crypto');
  process.stdout.write(createHash('sha256').update(readFileSync(local(args[3]))).digest('hex') + '  ' + args[3]);
} else if(args[2] === 'cat') {
  if(process.env.HEADER_TEST_FAIL_READ && args[3].endsWith('/index.html')) process.exit(1);
  process.stdout.write(args[3].endsWith('.mac-fonts-revision') ? 'a'.repeat(64) : readFileSync(local(args[3])));
}
else if(args[2] === 'sh') {
  copyFileSync(local(args[6]), local(args[7]));
  if(process.env.HEADER_TEST_INTERRUPT && args[7].endsWith('index.html')) process.kill(process.ppid, 'SIGKILL');
} else if(args[2] === 'mkdir') mkdirSync(local(args[4]), {recursive:true});
else if(args[2]?.endsWith('flush-cache.sh')) {
  writeFileSync(join(root, 'cache-tag'), args.at(-1));
  if(process.env.HEADER_TEST_ROLE) appendFileSync(join(root, 'sequence'), process.env.HEADER_TEST_ROLE + ':flush\\n');
}
`, { mode: 0o700 });
  const run = (operation, env = {}) => execute(process.execPath, [join(root, 'scripts/header.mjs'), operation], {
    env: { ...process.env, PATH: join(root, 'fake-bin') + ':' + process.env.PATH, ONLYOFFICE_TEST_ROOT: root, HEADER_TEST_ROOT: root, ...env }
  });
  const state = async () => JSON.parse(await readFile(join(root, 'data/header/state.json'), 'utf8'));
  return { root, sources, asset, restore, run, state };
}

test('header installation survives recreated assets and disabling restores byte-identical HTML and gzip', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  assert.equal((await setup.state()).ready, true);
  assert.notEqual(await readFile(setup.asset('html'), 'utf8'), setup.sources.html);
  await setup.restore();
  await setup.run('sync');
  assert.equal((await setup.state()).ready, true);
  assert.notEqual(await readFile(setup.asset('html'), 'utf8'), setup.sources.html);
  await setup.run('disable');
  assert.equal((await setup.state()).ready, false);
  assert.equal(await readFile(setup.asset('html'), 'utf8'), setup.sources.html);
  assert.equal(gunzipSync(await readFile(setup.asset('html') + '.gz')).toString(), setup.sources.html);
});

test('Header hashes and version are checked before changing native files', async context => {
  const setup = await fixture(context);
  await writeFile(setup.asset('header'), 'unknown header');
  await assert.rejects(setup.run('enable'), /interface incompatível/);
  assert.equal(await readFile(setup.asset('html'), 'utf8'), setup.sources.html);
  await setup.restore();
  await assert.rejects(setup.run('enable', { HEADER_TEST_VERSION: '11.0.0' }), /versão incompatível/);
  assert.equal(await readFile(setup.asset('html'), 'utf8'), setup.sources.html);
});

test('startup rolls back interrupted installation without overwriting an unknown native file', async context => {
  const setup = await fixture(context);
  await assert.rejects(setup.run('enable', { HEADER_TEST_INTERRUPT: '1' }), { signal: 'SIGKILL' });
  assert.equal((await setup.state()).installing, true);
  await setup.run('sync');
  assert.equal((await setup.state()).ready, false);
  assert.equal(await readFile(setup.asset('html'), 'utf8'), setup.sources.html);
  await writeFile(setup.asset('html'), 'unrecognized');
  await assert.rejects(setup.run('enable'), /Interface desconhecida/);
  assert.equal(await readFile(setup.asset('html'), 'utf8'), 'unrecognized');
});

test('a changed header disables an already installed header and restores the owned HTML', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  await writeFile(setup.asset('header'), 'changed header');
  await assert.rejects(setup.run('sync'), /interface incompatível/);
  assert.equal((await setup.state()).ready, false);
  assert.equal(await readFile(setup.asset('html'), 'utf8'), setup.sources.html);
});

test('startup restores an active patch after a transient early read failure', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  await assert.rejects(setup.run('sync', { HEADER_TEST_FAIL_READ: '1' }));
  await setup.run('sync');
  assert.equal(digest(await readFile(setup.asset('html'))), digest(setup.sources.html));
  assert.equal((await setup.state()).ready, false);
  assert.equal((await setup.state()).installing, undefined);
});

test('an unknown live gzip is preserved even beside a recognized HTML', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  const compressed = gzipSync('unknown native compressed source');
  await writeFile(setup.asset('html') + '.gz', compressed);
  const installedHash = digest(await readFile(setup.asset('html')));
  await assert.rejects(setup.run('sync'), /Interface desconhecida/);
  assert.equal(digest(await readFile(setup.asset('html') + '.gz')), digest(compressed));
  assert.equal(digest(await readFile(setup.asset('html'))), installedHash);
});

test('a changed header after interrupted disable restores a recognized patched gzip independently', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  await assert.rejects(setup.run('disable', { HEADER_TEST_INTERRUPT: '1' }), { signal: 'SIGKILL' });
  assert.equal(digest(await readFile(setup.asset('html'))), digest(setup.sources.html));
  assert.notEqual(digest(gunzipSync(await readFile(setup.asset('html') + '.gz'))), digest(setup.sources.html));
  await writeFile(setup.asset('header'), 'changed header');
  await assert.rejects(setup.run('sync'), /interface incompatível/);
  assert.equal(digest(gunzipSync(await readFile(setup.asset('html') + '.gz'))), digest(setup.sources.html));
});

test('verified recreated native assets replace a corrupt saved gzip backup', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  await setup.restore();
  await writeFile(join(setup.root, 'data/header/index.original.html.gz'), 'truncated backup');
  await setup.run('sync');
  assert.equal((await setup.state()).ready, true);
  assert.equal(digest(gunzipSync(await readFile(join(setup.root, 'data/header/index.original.html.gz')))), digest(setup.sources.html));
});

test('a verified native gzip recovers a patched HTML even if its plain backup is corrupt', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  await writeFile(setup.asset('html') + '.gz', gzipSync(setup.sources.html));
  await writeFile(join(setup.root, 'data/header/index.original.html'), 'corrupt plain backup');
  await writeFile(setup.asset('header'), 'changed header');
  await assert.rejects(setup.run('sync'), /interface incompatível/);
  assert.equal(digest(await readFile(setup.asset('html'))), digest(setup.sources.html));
});


test('header cache invalidation preserves grid and style revisions', async context => {
  const setup = await fixture(context);
  for (const name of ['grid', 'style-editor']) {
    await mkdir(join(setup.root, 'data', name), { recursive: true });
    await writeFile(join(setup.root, 'data', name, 'state.json'), JSON.stringify({ ready: true, revision: 'b'.repeat(16) }));
  }
  await setup.run('enable');
  assert.match(await readFile(join(setup.root, 'cache-tag'), 'utf8'), /^a{64}_grid_b{16}_style_b{16}_header_[a-f0-9]{16}$/);
  await setup.run('disable');
  assert.match(await readFile(join(setup.root, 'cache-tag'), 'utf8'), /^a{64}_grid_b{16}_style_b{16}$/);
});
