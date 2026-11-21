import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, mkdir, readFile, writeFile, cp, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { hashes, version } from '../extensions/style-editor/menu-patch.mjs';

const execute = promisify(execFile);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const native = '/var/www/onlyoffice/documentserver/web-apps/apps/documenteditor/main/app';
async function fixture(context) {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-style-installer-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  for (const file of ['scripts/style-editor.mjs', 'extensions/contextual-indent/cache-tag.mjs', 'server/files.mjs', 'server/paths.mjs', 'extensions/style-editor/menu-patch.mjs', 'extensions/style-editor/exclude-style.mjs', 'extensions/style-editor/native-font-compat.mjs']) {
    await mkdir(dirname(join(root, file)), { recursive: true });
    await cp(new URL(`../${file}`, import.meta.url), join(root, file));
  }
  await cp(new URL('../extensions/style-editor/plugin', import.meta.url), join(root, 'extensions/style-editor/plugin'), { recursive: true });
  const sources = { view: '                                editStyleMenuDeleteAll\n', controller: 'var menu = this.toolbar.styleMenu;\nmenu.items[1].setVisible(!isDefault);\n            var arr = [];\n            var mainController;\n                arr.push({\n                    imageUrl: style.asc_getImage(),\n});\n                listStyles.fillComboView((styleRec) ? styleRec : listStyles.menuPicker.store.at(0), true);\n                Common.NotificationCenter.trigger(\'edit:complete\', this);' };
  sources.picker = await readFile(new URL('./fixtures/native-dimension-picker.js', import.meta.url), 'utf8');
  let patchSource = await readFile(join(root, 'extensions/style-editor/menu-patch.mjs'), 'utf8');
  for (const kind of Object.keys(sources)) patchSource = patchSource.replace(hashes[kind], digest(sources[kind]));
  await writeFile(join(root, 'extensions/style-editor/menu-patch.mjs'), patchSource);
  const asset = kind => join(root, 'engine', kind === 'picker' ? '/var/www/onlyoffice/documentserver/web-apps/apps/common/main/lib/component/DimensionPicker.js' : `${native}/${kind}/Toolbar.js`);
  const restore = async () => {
    for (const kind of Object.keys(sources)) {
      await mkdir(dirname(asset(kind)), { recursive: true });
      await writeFile(asset(kind), sources[kind]);
      await writeFile(`${asset(kind)}.gz`, gzipSync(sources[kind]));
    }
  };
  await restore();
  await mkdir(join(root, 'fake-bin'));
  await writeFile(join(root, 'fake-bin/docker'), `#!${process.execPath}
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
const root = process.env.STYLE_TEST_ROOT;
const args = process.argv.slice(4);
const local = path => join(root, 'engine', path);
if(args[2] === 'dpkg-query' && process.env.STYLE_TEST_DELAY) {
  writeFileSync(join(root, 'delay-started'), '1');
  await new Promise(resolve => setTimeout(resolve, Number(process.env.STYLE_TEST_DELAY)));
}
if(args[0] === 'cp') {
  const destination = local(args[2].replace('onlyoffice-desktop-test:', ''));
  mkdirSync(dirname(destination), {recursive:true});
  if(args[1].endsWith('/.')) cpSync(args[1], destination, {recursive:true});
  else copyFileSync(args[1], destination);
} else if(args[2] === 'dpkg-query') process.stdout.write(process.env.STYLE_TEST_VERSION || '${version}');
else if(args[2] === 'cat') process.stdout.write(args[3].endsWith('.mac-fonts-revision') ? 'a'.repeat(64) : readFileSync(local(args[3])));
else if(args[2] === 'mkdir') mkdirSync(local(args[4]), {recursive:true});
else if(args[2] === 'sh') {
  copyFileSync(local(args[6]), local(args[7]));
  if(process.env.STYLE_TEST_INTERRUPT && args[7].endsWith('/view/Toolbar.js')) process.kill(process.ppid, 'SIGKILL');
} else if(args[2]?.endsWith('flush-cache.sh')) writeFileSync(join(root, 'cache-tag'), args.at(-1));
`, { mode: 0o700 });
  const run = (operation, environment = {}) => execute(process.execPath, [join(root, 'scripts/style-editor.mjs'), operation], {
    env: { ...process.env, PATH: `${join(root, 'fake-bin')}:${process.env.PATH}`, ONLYOFFICE_TEST_ROOT: root, STYLE_TEST_ROOT: root, ...environment }
  });
  const state = async () => JSON.parse(await readFile(join(root, 'data/style-editor/state.json'), 'utf8'));
  return { root, sources, asset, restore, run, state };
}

test('an interrupted first installation journals its hashes and startup sync restores mixed assets', async context => {
  const setup = await fixture(context);
  await assert.rejects(setup.run('enable', { STYLE_TEST_INTERRUPT: '1' }), { signal: 'SIGKILL' });
  const pending = await setup.state();
  assert.equal(pending.ready, false);
  assert.equal(pending.installing, true);
  assert.equal(digest(await readFile(setup.asset('view'))), pending.patched.view);
  assert.equal(await readFile(setup.asset('controller'), 'utf8'), setup.sources.controller);
  await setup.run('sync');
  assert.equal((await setup.state()).enabled, false);
  assert.equal((await setup.state()).installing, undefined);
  for (const kind of Object.keys(setup.sources)) assert.equal(await readFile(setup.asset(kind), 'utf8'), setup.sources[kind]);
});

test('startup reconciles recreated assets and disable restores originals and their cache tag', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  await setup.restore();
  await setup.run('sync');
  assert.equal((await setup.state()).ready, true);
  assert.equal((await setup.state()).enabled, true);
  assert.notEqual(await readFile(setup.asset('view'), 'utf8'), setup.sources.view);
  for (const kind of Object.keys(setup.sources)) {
    const bytes = await readFile(setup.asset(kind));
    assert.equal(digest(bytes), (await setup.state()).patched[kind]);
    assert.deepEqual(gunzipSync(await readFile(setup.asset(kind) + '.gz')), bytes);
  }
  await setup.run('disable');
  assert.equal((await setup.state()).enabled, false);
  assert.equal(await readFile(join(setup.root, 'cache-tag'), 'utf8'), 'a'.repeat(64));
  for (const kind of Object.keys(setup.sources)) assert.deepEqual(await readFile(setup.asset(kind) + '.gz'), gzipSync(setup.sources[kind]));
  for (const kind of Object.keys(setup.sources)) assert.equal(await readFile(setup.asset(kind), 'utf8'), setup.sources[kind]);
});

test('unrecognized native assets or versions fail closed without overwriting unknown code', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  await writeFile(setup.asset('controller'), 'unknown native code');
  await assert.rejects(setup.run('sync'), /desconhecida/);
  assert.equal((await setup.state()).ready, false);
  assert.equal((await setup.state()).enabled, false);
  assert.equal(await readFile(setup.asset('controller'), 'utf8'), 'unknown native code');
  await setup.restore();
  await setup.run('enable');
  await assert.rejects(setup.run('sync', { STYLE_TEST_VERSION: '11.0.0' }), /diferente/);
  assert.equal((await setup.state()).ready, false);
});

test('concurrent enable and disable are serialized by the native process lock', async context => {
  const setup = await fixture(context);
  const enabling = setup.run('enable', { STYLE_TEST_DELAY: '500' });
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await readFile(join(setup.root, 'delay-started')).catch(() => null)) break;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  await Promise.all([enabling, setup.run('disable')]);
  assert.equal((await setup.state()).ready, false);
  for (const kind of Object.keys(setup.sources)) assert.equal(await readFile(setup.asset(kind), 'utf8'), setup.sources[kind]);
});

test('a stuck Docker command times out with the extension disabled', async context => {
  const setup = await fixture(context);
  await assert.rejects(setup.run('enable', { STYLE_TEST_DELAY: '30000' }));
  assert.equal((await setup.state()).ready, false);
  for (const kind of Object.keys(setup.sources)) assert.equal(await readFile(setup.asset(kind), 'utf8'), setup.sources[kind]);
});

test('style installation and removal retain the grid cache revision', async context => {
  const setup = await fixture(context);
  await mkdir(join(setup.root, 'data/grid'), { recursive: true });
  await writeFile(join(setup.root, 'data/grid/state.json'), JSON.stringify({ ready: true, revision: '1234567890abcdef' }));
  await setup.run('enable');
  assert.match(await readFile(join(setup.root, 'cache-tag'), 'utf8'), /^a{64}_grid_1234567890abcdef_style_/);
  await setup.run('disable');
  assert.equal(await readFile(join(setup.root, 'cache-tag'), 'utf8'), 'a'.repeat(64) + '_grid_1234567890abcdef');
});

test('toolbar code changes invalidate browser caches even when dialog assets are identical', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  const before = await setup.state();
  const path = join(setup.root, 'extensions/style-editor/menu-patch.mjs');
  const source = await readFile(path, 'utf8');
  await writeFile(path, source.replace("caption: 'Editar estilo…'", "caption: 'Editar estilo… '"));
  await setup.run('sync');
  const after = await setup.state();
  assert.notEqual(after.patched.view, before.patched.view);
  assert.notEqual(after.revision, before.revision);
  await setup.run('disable');
  for (const kind of Object.keys(setup.sources)) assert.equal(await readFile(setup.asset(kind), 'utf8'), setup.sources[kind]);
});

test('dimension picker changes invalidate caches and an unknown picker is never overwritten', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  const before = await setup.state();
  const path = join(setup.root, 'extensions/style-editor/menu-patch.mjs');
  const source = await readFile(path, 'utf8');
  await writeFile(path, source.replace('me.curColumns <= 0', 'me.curColumns < 1'));
  await setup.run('sync');
  const after = await setup.state();
  assert.notEqual(after.patched.picker, before.patched.picker);
  assert.notEqual(after.revision, before.revision);
  await writeFile(setup.asset('picker'), 'unknown native picker');
  await assert.rejects(setup.run('sync'), /desconhecida/);
  assert.equal((await setup.state()).ready, false);
  assert.equal(await readFile(setup.asset('picker'), 'utf8'), 'unknown native picker');
});
