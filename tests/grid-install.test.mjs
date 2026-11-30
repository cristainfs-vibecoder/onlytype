import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, mkdir, readFile, writeFile, cp, rm, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';

const execute = promisify(execFile);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const native = '/var/www/onlyoffice/documentserver/';
async function fixture(context) {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-grid-install-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  for (const path of ['scripts/grid.mjs', 'extensions/contextual-indent/cache-tag.mjs', 'server/files.mjs', 'server/paths.mjs', 'extensions/grid/patch.mjs', 'extensions/grid/grid.js',
    'extensions/grid/bundle.mjs', 'extensions/grid/dialog.js', 'extensions/grid/dialog.html', 'extensions/grid/dialog.css',
    'public/components/quill/design-system.css', 'public/components/quill/components.css',
    'public/components/quill/icons.svg', 'public/components/quill/fonts/inter-latin-wght-normal.woff2']) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await cp(new URL(`../${path}`, import.meta.url), join(root, path));
  }
  const { hashes } = await import('../extensions/grid/patch.mjs');
  const sources = { controller: "define([\n    'core',\n], function () {\n    DE.Controllers.ViewTab = {};\nvar handlers = {\n        onDocumentReady: function() {\n        }\n};\n});", sdk: 'sdk-main', sdkMin: 'sdk-min' };
  const paths = { controller: native + 'web-apps/apps/documenteditor/main/app/controller/ViewTab.js', sdk: native + 'sdkjs/word/sdk-all.js', sdkMin: native + 'sdkjs/word/sdk-all-min.js' };
  let patch = await readFile(join(root, 'extensions/grid/patch.mjs'), 'utf8');
  for (const key of Object.keys(sources)) patch = patch.replace(hashes[key], digest(sources[key]));
  const maintainedSources = { sdkMaintained: 'sdk-maintained-main', sdkMinMaintained: 'sdk-maintained-min', sdkMaintainedPrevious: 'sdk-maintained-previous-main',
    sdkGlyphPhasePrevious: 'sdk-phase-previous', sdkGlyphPhase: 'sdk-phase-current', sdkMinGlyphPhase: 'sdk-phase-common', sdkParagraphComposer: 'sdk-composer-current', sdkMinParagraphComposer: 'sdk-composer-common', sdkContextualSpacing: 'sdk-spacing-current', sdkMinContextualSpacing: 'sdk-spacing-common', sdkFontFeatures: 'sdk-font-current', sdkFontFeaturesPrevious: 'sdk-font-previous', sdkMinFontFeatures: 'sdk-font-common' };
  maintainedSources.sdkMirrorMargins = 'sdk-mirror-margins';
  maintainedSources.sdkLastLineContent = 'sdk-last-line-content';
  maintainedSources.sdkDrawingGrid = 'sdk-drawing-grid';
  maintainedSources.sdkMinDrawingGrid = 'sdk-drawing-grid-common';
  maintainedSources.sdkMinLastLineAdjustment = 'sdk-mirror-margins-common';
  for (const [key, source] of Object.entries(maintainedSources)) if (hashes[key]) patch = patch.replace(`${key}: '${hashes[key]}'`, `${key}: '${digest(source)}'`);
  await writeFile(join(root, 'extensions/grid/patch.mjs'), patch);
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
const root = process.env.GRID_TEST_ROOT;
const args = process.argv.slice(4);
const local = path => join(root, 'engine', path);
if(args[2] === 'dpkg-query' && process.env.GRID_TEST_ROLE) {
  appendFileSync(join(root, 'sequence'), process.env.GRID_TEST_ROLE + ':preflight\\n');
  if(process.env.GRID_TEST_DELAY) {
    writeFileSync(join(root, 'delay-started'), '1');
    await new Promise(resolve => setTimeout(resolve, Number(process.env.GRID_TEST_DELAY)));
  }
}
if(args[0] === 'cp') {
  const destination = local(args[2].replace('onlyoffice-desktop-test:', ''));
  mkdirSync(dirname(destination), {recursive:true});
  if(args[1].endsWith('/.')) cpSync(args[1], destination, {recursive:true});
  else copyFileSync(args[1], destination);
} else if(args[2] === 'dpkg-query') process.stdout.write(process.env.GRID_TEST_VERSION || '10.0.0-169');
else if(args[2] === 'sha256sum') {
  const { createHash } = await import('node:crypto');
  process.stdout.write(createHash('sha256').update(readFileSync(local(args[3]))).digest('hex') + '  ' + args[3]);
} else if(args[2] === 'cat') {
  if(process.env.GRID_TEST_FAIL_READ && args[3].endsWith('/ViewTab.js')) process.exit(1);
  process.stdout.write(args[3].endsWith('.mac-fonts-revision') ? 'a'.repeat(64) : readFileSync(local(args[3])));
}
else if(args[2] === 'sh') {
  copyFileSync(local(args[6]), local(args[7]));
  if(process.env.GRID_TEST_INTERRUPT && args[7].endsWith('ViewTab.js')) process.kill(process.ppid, 'SIGKILL');
} else if(args[2] === 'mkdir') mkdirSync(local(args[4]), {recursive:true});
else if(args[2]?.endsWith('flush-cache.sh')) {
  writeFileSync(join(root, 'cache-tag'), args.at(-1));
  if(process.env.GRID_TEST_ROLE) appendFileSync(join(root, 'sequence'), process.env.GRID_TEST_ROLE + ':flush\\n');
}
`, { mode: 0o700 });
  const run = (operation, env = {}) => execute(process.execPath, [join(root, 'scripts/grid.mjs'), operation], {
    env: { ...process.env, PATH: join(root, 'fake-bin') + ':' + process.env.PATH, ONLYOFFICE_TEST_ROOT: root, GRID_TEST_ROOT: root, ...env }
  });
  const state = async () => JSON.parse(await readFile(join(root, 'data/grid/state.json'), 'utf8'));
  return { root, sources, maintainedSources, asset, restore, run, state };
}

test('grid installation survives recreated assets and disabling restores byte-identical JS and gzip', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  assert.equal((await setup.state()).ready, true);
  assert.notEqual(await readFile(setup.asset('controller'), 'utf8'), setup.sources.controller);
  await setup.restore();
  await setup.run('sync');
  assert.equal((await setup.state()).ready, true);
  assert.notEqual(await readFile(setup.asset('controller'), 'utf8'), setup.sources.controller);
  await setup.run('disable');
  assert.equal((await setup.state()).ready, false);
  assert.equal(await readFile(setup.asset('controller'), 'utf8'), setup.sources.controller);
  assert.equal(gunzipSync(await readFile(setup.asset('controller') + '.gz')).toString(), setup.sources.controller);
});

test('SDK hashes and version are checked before changing native files', async context => {
  const setup = await fixture(context);
  await writeFile(setup.asset('sdkMin'), 'unknown SDK');
  await assert.rejects(setup.run('enable'), /SDK incompatível/);
  assert.equal(await readFile(setup.asset('controller'), 'utf8'), setup.sources.controller);
  await setup.restore();
  await assert.rejects(setup.run('enable', { GRID_TEST_VERSION: '11.0.0' }), /versão incompatível/);
  assert.equal(await readFile(setup.asset('controller'), 'utf8'), setup.sources.controller);
});

test('startup rolls back interrupted installation without overwriting an unknown native file', async context => {
  const setup = await fixture(context);
  await assert.rejects(setup.run('enable', { GRID_TEST_INTERRUPT: '1' }), { signal: 'SIGKILL' });
  assert.equal((await setup.state()).installing, true);
  await setup.run('sync');
  assert.equal((await setup.state()).ready, false);
  assert.equal(await readFile(setup.asset('controller'), 'utf8'), setup.sources.controller);
  await writeFile(setup.asset('controller'), 'unrecognized');
  await assert.rejects(setup.run('enable'), /Interface desconhecida/);
  assert.equal(await readFile(setup.asset('controller'), 'utf8'), 'unrecognized');
});

test('a changed SDK disables an already installed grid and restores the owned controller', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  await writeFile(setup.asset('sdkMin'), 'changed SDK');
  await assert.rejects(setup.run('sync'), /SDK incompatível/);
  assert.equal((await setup.state()).ready, false);
  assert.equal(await readFile(setup.asset('controller'), 'utf8'), setup.sources.controller);
});

test('startup restores an active patch after a transient early read failure', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  await assert.rejects(setup.run('sync', { GRID_TEST_FAIL_READ: '1' }));
  await setup.run('sync');
  assert.equal(digest(await readFile(setup.asset('controller'))), digest(setup.sources.controller));
  assert.equal((await setup.state()).ready, false);
  assert.equal((await setup.state()).installing, undefined);
});

test('an unknown live gzip is preserved even beside a recognized controller', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  const compressed = gzipSync('unknown native compressed source');
  await writeFile(setup.asset('controller') + '.gz', compressed);
  const installedHash = digest(await readFile(setup.asset('controller')));
  await assert.rejects(setup.run('sync'), /Interface desconhecida/);
  assert.equal(digest(await readFile(setup.asset('controller') + '.gz')), digest(compressed));
  assert.equal(digest(await readFile(setup.asset('controller'))), installedHash);
});

test('a changed SDK after interrupted disable restores a recognized patched gzip independently', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  await assert.rejects(setup.run('disable', { GRID_TEST_INTERRUPT: '1' }), { signal: 'SIGKILL' });
  assert.equal(digest(await readFile(setup.asset('controller'))), digest(setup.sources.controller));
  assert.notEqual(digest(gunzipSync(await readFile(setup.asset('controller') + '.gz'))), digest(setup.sources.controller));
  await writeFile(setup.asset('sdkMin'), 'changed SDK');
  await assert.rejects(setup.run('sync'), /SDK incompatível/);
  assert.equal(digest(gunzipSync(await readFile(setup.asset('controller') + '.gz'))), digest(setup.sources.controller));
});

test('verified recreated native assets replace a corrupt saved gzip backup', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  await setup.restore();
  await writeFile(join(setup.root, 'data/grid/controller.original.js.gz'), 'truncated backup');
  await setup.run('sync');
  assert.equal((await setup.state()).ready, true);
  assert.equal(digest(gunzipSync(await readFile(join(setup.root, 'data/grid/controller.original.js.gz')))), digest(setup.sources.controller));
});

test('a verified native gzip recovers a patched JS even if its plain backup is corrupt', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  await writeFile(setup.asset('controller') + '.gz', gzipSync(setup.sources.controller));
  await writeFile(join(setup.root, 'data/grid/controller.original.js'), 'corrupt plain backup');
  await writeFile(setup.asset('sdkMin'), 'changed SDK');
  await assert.rejects(setup.run('sync'), /SDK incompatível/);
  assert.equal(digest(await readFile(setup.asset('controller'))), digest(setup.sources.controller));
});

test('grid and style installers serialize shared cache changes across both extensions', async context => {
  const setup = await fixture(context);
  for (const file of ['scripts/style-editor.mjs', 'extensions/style-editor/menu-patch.mjs', 'extensions/style-editor/exclude-style.mjs', 'extensions/style-editor/native-font-compat.mjs']) {
    await mkdir(dirname(join(setup.root, file)), { recursive: true });
    await cp(new URL(`../${file}`, import.meta.url), join(setup.root, file));
  }
  await cp(new URL('../extensions/style-editor/plugin', import.meta.url), join(setup.root, 'extensions/style-editor/plugin'), { recursive: true });
  const { hashes } = await import('../extensions/style-editor/menu-patch.mjs');
  const samples = { view: '                                editStyleMenuDeleteAll\n', controller: 'var menu = this.toolbar.styleMenu;\nmenu.items[1].setVisible(!isDefault);\n            var arr = [];\n            var mainController;\n                arr.push({\n                    imageUrl: style.asc_getImage(),\n});\n                listStyles.fillComboView((styleRec) ? styleRec : listStyles.menuPicker.store.at(0), true);\n                Common.NotificationCenter.trigger(\'edit:complete\', this);' };
  samples.picker = await readFile(new URL('./fixtures/native-dimension-picker.js', import.meta.url), 'utf8');
  let patch = await readFile(join(setup.root, 'extensions/style-editor/menu-patch.mjs'), 'utf8');
  for (const [kind, source] of Object.entries(samples)) {
    patch = patch.replace(hashes[kind], digest(source));
    const file = join(setup.root, 'engine', native, ...(kind === 'picker' ? ['web-apps/apps/common/main/lib/component/DimensionPicker.js'] : ['web-apps/apps/documenteditor/main/app', kind, 'Toolbar.js']));
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, source);
    await writeFile(file + '.gz', gzipSync(source));
  }
  await writeFile(join(setup.root, 'extensions/style-editor/menu-patch.mjs'), patch);
  const styleRun = (operation, env = {}) => execute(process.execPath, [join(setup.root, 'scripts/style-editor.mjs'), operation], {
    env: { ...process.env, PATH: join(setup.root, 'fake-bin') + ':' + process.env.PATH, ONLYOFFICE_TEST_ROOT: setup.root, GRID_TEST_ROOT: setup.root, ...env }
  });
  await mkdir(join(setup.root, 'data/header'), { recursive: true });
  await writeFile(join(setup.root, 'data/header/state.json'), JSON.stringify({ ready: true, revision: 'c'.repeat(16) }));
  await styleRun('enable');
  assert.match(await readFile(join(setup.root, 'cache-tag'), 'utf8'), /_header_c{16}$/);
  const grid = setup.run('enable', { GRID_TEST_ROLE: 'grid', GRID_TEST_DELAY: '600' });
  let started = false;
  for (let i = 0; i < 100; i++) {
    if (await access(join(setup.root, 'delay-started')).then(() => true, () => false)) { started = true; break; }
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.equal(started, true);
  await Promise.all([grid, styleRun('disable', { GRID_TEST_ROLE: 'style' })]);
  const sequence = (await readFile(join(setup.root, 'sequence'), 'utf8')).trim().split('\n');
  assert.ok(sequence.indexOf('style:preflight') > sequence.indexOf('grid:flush'), sequence.join(', '));
  assert.match(await readFile(join(setup.root, 'cache-tag'), 'utf8'), /^a{64}_grid_[a-f0-9]{16}_header_c{16}$/);
});

test('a self-declared maintained SDK with unknown hashes is refused and the owned grid is restored', async context => {
  const setup = await fixture(context);
  await setup.run('enable');
  const main = 'unknown-maintained-sdk', min = 'unknown-maintained-sdk-min';
  await writeFile(setup.asset('sdk'), main);
  await writeFile(setup.asset('sdkMin'), min);
  await mkdir(join(setup.root, 'data/contextual-indent'), { recursive: true });
  await writeFile(join(setup.root, 'data/contextual-indent/state.json'), JSON.stringify({ enabled: true, installing: false, version: '10.0.0-169', built: { 'sdk-all.js': digest(main), 'sdk-all-min.js': digest(min) } }));
  await assert.rejects(setup.run('sync'), /SDK incompatível/);
  assert.equal((await setup.state()).ready, false);
  assert.equal(digest(await readFile(setup.asset('controller'))), digest(setup.sources.controller));
});

test('the verified maintained SDK pair is accepted while a mixed pair is refused', async context => {
  const setup = await fixture(context);
  const main = setup.maintainedSources.sdkMaintained, min = setup.maintainedSources.sdkMinMaintained;
  await writeFile(setup.asset('sdk'), main);
  await writeFile(setup.asset('sdkMin'), min);
  await mkdir(join(setup.root, 'data/contextual-indent'), { recursive: true });
  const state = { enabled: true, installing: false, version: '10.0.0-169', built: { 'sdk-all.js': digest(main), 'sdk-all-min.js': digest(min) } };
  await writeFile(join(setup.root, 'data/contextual-indent/state.json'), JSON.stringify(state));
  await setup.run('enable');
  assert.equal((await setup.state()).ready, true);
  await writeFile(setup.asset('sdkMin'), setup.sources.sdkMin);
  state.built['sdk-all-min.js'] = digest(setup.sources.sdkMin);
  await writeFile(join(setup.root, 'data/contextual-indent/state.json'), JSON.stringify(state));
  await assert.rejects(setup.run('sync'), /SDK incompatível/);
  assert.equal((await setup.state()).ready, false);
});

test('font-feature SDK upgrades and rollback retain the grid only for exact approved pairs', async context => {
  const setup = await fixture(context);
  const min = setup.maintainedSources.sdkMinFontFeatures;
  for (const main of [setup.maintainedSources.sdkFontFeatures, setup.maintainedSources.sdkFontFeaturesPrevious]) {
    await writeFile(setup.asset('sdk'), main);
    await writeFile(setup.asset('sdkMin'), min);
    await mkdir(join(setup.root, 'data/contextual-indent'), { recursive: true });
    await writeFile(join(setup.root, 'data/contextual-indent/state.json'), JSON.stringify({
      enabled: true, installing: false, version: '10.0.0-169', fontFeaturesRevision: 'a'.repeat(64),
      built: { 'sdk-all.js': digest(main), 'sdk-all-min.js': digest(min) },
    }));
    await setup.run('enable');
    assert.equal((await setup.state()).ready, true);
  }
  await writeFile(setup.asset('sdkMin'), 'unknown-mixed-common');
  await assert.rejects(setup.run('sync'), /SDK incompatível/);
  assert.equal((await setup.state()).ready, false);
});


test('grid remains active when a failed SDK activation rolls back to the previous approved pair', async context => {
  const setup = await fixture(context);
  const min = setup.maintainedSources.sdkMinMaintained;
  await mkdir(join(setup.root, 'data/contextual-indent'), { recursive: true });
  const activate = async main => {
    await writeFile(setup.asset('sdk'), main);
    await writeFile(setup.asset('sdkMin'), min);
    await writeFile(join(setup.root, 'data/contextual-indent/state.json'), JSON.stringify({
      enabled: true, installing: false, version: '10.0.0-169',
      built: { 'sdk-all.js': digest(main), 'sdk-all-min.js': digest(min) },
    }));
  };
  await activate(setup.maintainedSources.sdkMaintained);
  await setup.run('enable');
  const controller = digest(await readFile(setup.asset('controller')));
  await activate(setup.maintainedSources.sdkMaintainedPrevious);
  await setup.run('sync');
  assert.equal((await setup.state()).ready, true);
  assert.equal(digest(await readFile(setup.asset('controller'))), controller);
});


test('contextual spacing SDK uses its exact pair and rejects a mixed previous common SDK', async context => {
  const setup = await fixture(context);
  const main = setup.maintainedSources.sdkContextualSpacing, min = setup.maintainedSources.sdkMinContextualSpacing;
  await writeFile(setup.asset('sdk'), main);
  await writeFile(setup.asset('sdkMin'), min);
  await mkdir(join(setup.root, 'data/contextual-indent'), { recursive: true });
  const state = { enabled: true, installing: false, version: '10.0.0-169', fontFeaturesRevision: 'a'.repeat(64), built: { 'sdk-all.js': digest(main), 'sdk-all-min.js': digest(min) } };
  await writeFile(join(setup.root, 'data/contextual-indent/state.json'), JSON.stringify(state));
  await setup.run('enable');
  assert.equal((await setup.state()).ready, true);
  await writeFile(setup.asset('sdkMin'), setup.maintainedSources.sdkMinFontFeatures);
  state.built['sdk-all-min.js'] = digest(setup.maintainedSources.sdkMinFontFeatures);
  await writeFile(join(setup.root, 'data/contextual-indent/state.json'), JSON.stringify(state));
  await assert.rejects(setup.run('sync'), /SDK incompatível/);
});


for (const [name, sdk, sdkMin] of [
  ['paragraph composer', 'sdkParagraphComposer', 'sdkMinParagraphComposer'],
  ['mirror margins', 'sdkMirrorMargins', 'sdkMinLastLineAdjustment'],
  ['last-line content', 'sdkLastLineContent', 'sdkMinLastLineAdjustment'],
  ['document drawing grid', 'sdkDrawingGrid', 'sdkMinDrawingGrid'],
]) test(`${name} SDK preserves the grid only for its verified exact pair`, async context => {
  const setup = await fixture(context);
  const main=setup.maintainedSources[sdk],min=setup.maintainedSources[sdkMin];
  await writeFile(setup.asset('sdk'),main);await writeFile(setup.asset('sdkMin'),min);
  await mkdir(join(setup.root,'data/contextual-indent'),{recursive:true});
  const state={enabled:true,installing:false,version:'10.0.0-169',fontFeaturesRevision:'a'.repeat(64),built:{'sdk-all.js':digest(main),'sdk-all-min.js':digest(min)}};
  await writeFile(join(setup.root,'data/contextual-indent/state.json'),JSON.stringify(state));
  await setup.run('enable');assert.equal((await setup.state()).ready,true);
  await writeFile(setup.asset('sdkMin'),'unknown');state.built['sdk-all-min.js']=digest('unknown');
  await writeFile(join(setup.root,'data/contextual-indent/state.json'),JSON.stringify(state));
  await assert.rejects(setup.run('sync'),/SDK incompatível/);
});

test('glyph phase SDK preserves the grid only for the exact registered pair', async context => {
  const setup = await fixture(context);
  const main = setup.maintainedSources.sdkGlyphPhase, min = setup.maintainedSources.sdkMinGlyphPhase;
  await writeFile(setup.asset('sdk'), main); await writeFile(setup.asset('sdkMin'), min);
  await mkdir(join(setup.root, 'data/contextual-indent'), {recursive:true});
  const state = {enabled:true,installing:false,version:'10.0.0-169',fontFeaturesRevision:'a'.repeat(64),built:{'sdk-all.js':digest(main),'sdk-all-min.js':digest(min)}};
  await writeFile(join(setup.root, 'data/contextual-indent/state.json'), JSON.stringify(state));
  await setup.run('enable'); assert.equal((await setup.state()).ready, true);
  await writeFile(setup.asset('sdkMin'), setup.maintainedSources.sdkMinParagraphComposer);
  state.built['sdk-all-min.js'] = digest(setup.maintainedSources.sdkMinParagraphComposer);
  await writeFile(join(setup.root, 'data/contextual-indent/state.json'), JSON.stringify(state));
  await assert.rejects(setup.run('sync'), /SDK incompatível/);
});
