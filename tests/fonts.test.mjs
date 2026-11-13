import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const { FontSync, createFontArchive, versionFontCatalog } = await import('../server/fonts.mjs').catch(() => ({}));

async function fixture(context, { onChange } = {}) {
  assert.equal(typeof FontSync, 'function', 'O sincronizador de fontes precisa existir');
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-fonts-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'Mac A'));
  await mkdir(join(root, 'Mac B'));
  const first = join(root, 'Mac A', 'Fonte com acentos.otf');
  const second = join(root, 'Mac B', 'Fonte com acentos.otf');
  await writeFile(first, 'fonte-a');
  await writeFile(second, 'fonte-b');
  const paths = [first, second];
  let revision = '';
  let installations = 0;
  let discoveries = 0;
  let failing = false;
  const engine = {
    revision: async () => revision,
    install: async plan => {
      installations += 1;
      for (const file of plan.files) assert.ok((await readFile(join(plan.directory, file))).length);
      if (failing) throw new Error('Motor indisponível');
      revision = plan.revision;
    },
  };
  const sync = new FontSync({ root: join(root, 'data'), discover: async () => { discoveries += 1; return [...paths]; }, engine, onChange });
  return { root, paths, sync, first, second, engine, get installations() { return installations; },
    get discoveries() { return discoveries; },
    fail: value => { failing = value; }, resetEngine: () => { revision = ''; } };
}

test('editor readiness reuses a verified catalog and explicit sync still detects font changes', async context => {
  let publications = 0;
  const files = await fixture(context, { onChange: async () => { publications += 1; } });
  assert.equal((await files.sync.ensure()).changed, false);
  assert.equal((await files.sync.ensure()).changed, false);
  assert.equal(files.discoveries, 1);
  assert.equal(publications, 1);
  assert.equal((await files.sync.sync()).changed, false);
  assert.equal(files.discoveries, 2);
  assert.equal(publications, 1);
  await writeFile(files.first, 'fonte-atualizada-no-mesmo-caminho');
  assert.equal((await files.sync.sync()).changed, true);
  assert.equal(publications, 2);
  files.resetEngine();
  await files.sync.ensure();
  assert.equal(files.installations, 3);
  assert.equal(publications, 3);
});

test('concurrent editor readiness publishes the new catalog once before returning', async context => {
  let entered;
  let release;
  let publications = 0;
  const active = new Promise(resolve => { entered = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  const files = await fixture(context, { onChange: async () => { publications += 1; entered(); await gate; } });
  const requests = [files.sync.ensure(), files.sync.ensure(), files.sync.sync()];
  const completed = Promise.all(requests);
  try {
    assert.equal(await Promise.race([active.then(() => true), completed.then(() => false)]), true);
    assert.equal(files.sync.state.syncing, true);
    assert.equal(publications, 1);
  } finally { release(); }
  const results = await completed;
  assert.equal(files.discoveries, 1);
  assert.equal(files.installations, 1);
  assert.equal(publications, 1);
  assert.equal(results[0].changed, false);
  assert.equal(results[1].changed, false);
  assert.equal(results[2].changed, true);
});

test('local fonts prepare while engine checks run, and a rejected check cannot publish them', async context => {
  const files = await fixture(context);
  const engineReady = Promise.withResolvers();
  let revisionChecks = 0;
  const revision = files.engine.revision;
  files.engine.revision = async () => { revisionChecks += 1; return revision(); };
  const prepared = Promise.withResolvers();
  const prepare = files.sync.prepareCatalog.bind(files.sync);
  files.sync.prepareCatalog = async () => {
    const catalog = await prepare();
    prepared.resolve();
    return catalog;
  };
  const sync = files.sync.sync({ engineReady: engineReady.promise });
  try {
    await Promise.race([prepared.promise, sync]);
    assert.equal(revisionChecks, 0);
    assert.equal(files.sync.state.syncing, true);
  } finally {
    engineReady.reject(new Error('Motor inválido'));
    await assert.rejects(sync, /Motor inválido/);
  }
  assert.equal(files.installations, 0);
  await assert.rejects(stat(join(files.root, 'data', 'manifest.json')), { code: 'ENOENT' });
  assert.equal((await files.sync.sync()).changed, true);
  assert.equal(files.installations, 1);
});

test('a periodic sync completing during the readiness probe does not cause a third discovery', async context => {
  const files = await fixture(context);
  await files.sync.sync();
  let entered;
  let release;
  let first = true;
  const active = new Promise(resolve => { entered = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  const revision = files.engine.revision;
  files.engine.revision = async () => {
    const value = await revision();
    if (first) { first = false; entered(); await gate; }
    return value;
  };
  const ready = files.sync.ensure();
  try {
    await active;
    assert.equal(files.discoveries, 1);
    await writeFile(files.first, 'nova-versao-da-fonte');
    await files.sync.sync();
  } finally { release(); await ready; }
  assert.equal((await ready).revision, files.sync.state.revision);
  assert.equal(files.discoveries, 2);
  assert.equal(files.installations, 2);
});

test('failed catalog publication remains retryable even when the engine already has the fonts', async context => {
  let attempts = 0;
  const files = await fixture(context, { onChange: async () => { if (++attempts === 1) throw Error('Publicação interrompida'); } });
  assert.ok((await files.sync.ensure()).warning);
  assert.ok(files.sync.state.error);
  const ready = await files.sync.ensure();
  assert.equal(attempts, 2);
  assert.equal(ready.error, null);
  assert.equal(files.installations, 1);
});

test('equal filenames do not collide and an unchanged catalog is not rebuilt', async context => {
  const files = await fixture(context);
  const first = await files.sync.sync();
  assert.equal(first.fontFiles, 2);
  assert.equal(first.changed, true);
  const manifest = JSON.parse(await readFile(join(files.root, 'data', 'manifest.json'), 'utf8'));
  const cached = join(files.root, 'data', 'files', manifest.files[0]);
  const before = (await stat(cached)).mtimeMs;
  const second = await files.sync.sync();
  assert.equal(second.changed, false);
  assert.equal(files.installations, 1);
  assert.equal((await stat(cached)).mtimeMs, before);
  assert.equal(await readFile(files.first, 'utf8'), 'fonte-a');
});

test('updated, added and removed Mac fonts update only the owned catalog', async context => {
  const files = await fixture(context);
  await files.sync.sync();
  await writeFile(files.first, 'fonte-a-atualizada');
  assert.equal((await files.sync.sync()).changed, true);
  files.paths.pop();
  assert.equal((await files.sync.sync()).fontFiles, 1);
  const added = join(files.root, 'Fonte nova.ttf');
  await writeFile(added, 'nova');
  files.paths.push(added);
  assert.equal((await files.sync.sync()).fontFiles, 2);
  assert.equal(files.installations, 4);
  assert.equal(await readFile(files.second, 'utf8'), 'fonte-b');
});

test('identical fonts in different Mac paths keep one stable cache without periodic rewrites', async context => {
  const files = await fixture(context);
  await writeFile(files.second, 'fonte-a');
  await files.sync.sync();
  const path = join(files.root, 'data', 'manifest.json');
  const before = await readFile(path, 'utf8');
  const manifest = JSON.parse(before);
  const cached = join(files.root, 'data', 'files', manifest.files[0]);
  const information = await stat(cached);
  await files.sync.sync();
  await files.sync.sync();
  assert.equal((await stat(cached)).ino, information.ino);
  assert.equal(await readFile(path, 'utf8'), before);
  assert.equal(files.installations, 1);
});

test('a recreated engine receives the catalog even when Mac fonts did not change', async context => {
  const files = await fixture(context);
  await files.sync.sync();
  files.resetEngine();
  assert.equal((await files.sync.sync()).changed, true);
  assert.equal(files.installations, 2);
});

test('concurrent requests share one sync and an engine failure remains retryable', async context => {
  const files = await fixture(context);
  files.fail(true);
  await assert.rejects(Promise.all([files.sync.sync(), files.sync.sync()]), /Motor indisponível/);
  assert.equal(files.installations, 1);
  files.fail(false);
  assert.equal((await files.sync.sync()).changed, true);
  assert.equal(files.installations, 2);
});

test('unsupported paths, missing fonts and an empty catalog do not replace the working catalog', async context => {
  const files = await fixture(context);
  const unsupported = join(files.root, 'not-a-font.txt');
  await writeFile(unsupported, 'não copiar');
  files.paths.push(unsupported);
  assert.equal((await files.sync.sync()).fontFiles, 2);
  files.paths.push(join(files.root, 'missing.ttf'));
  await assert.rejects(files.sync.sync());
  assert.equal(files.installations, 1);
  files.paths.splice(0);
  await assert.rejects(files.sync.sync(), /catálogo.*vazio/i);
  assert.equal(files.installations, 1);
});

test('font archives exclude macOS metadata unsupported by the Linux extractor', async context => {
  const files = await fixture(context);
  await promisify(execFile)('/usr/bin/xattr', ['-w', 'com.apple.CodexFontTest', 'private-mac-metadata', files.first]);
  const archive = join(files.root, 'font.tar');
  await createFontArchive(archive, join(files.root, 'Mac A'), ['Fonte com acentos.otf']);
  const bytes = await readFile(archive);
  assert.equal(bytes.includes(Buffer.from('com.apple.CodexFontTest')), false);
  assert.equal(bytes.includes(Buffer.from('private-mac-metadata')), false);
  const { stdout } = await promisify(execFile)('/usr/bin/tar', ['-tf', archive]);
  assert.equal(stdout.trim(), 'Fonte com acentos.otf');
});

test('a truncated cache is repaired from the Mac before engine recreation', async context => {
  const files = await fixture(context);
  await files.sync.sync();
  const manifest = JSON.parse(await readFile(join(files.root, 'data', 'manifest.json'), 'utf8'));
  const cached = join(files.root, 'data', 'files', manifest.sources[files.first].file);
  await writeFile(cached, 'corrompida');
  files.resetEngine();
  await files.sync.sync();
  assert.equal(await readFile(cached, 'utf8'), 'fonte-a');
});

test('separate synchronizers cannot install into the same catalog concurrently', async context => {
  const files = await fixture(context);
  let release;
  let entered;
  let installations = 0;
  const active = new Promise(resolve => { entered = resolve; });
  files.engine.install = async () => {
    installations += 1;
    if (installations > 1) return;
    entered();
    await new Promise(resolve => { release = resolve; });
  };
  const first = files.sync.sync();
  await active;
  const second = new FontSync({ root: join(files.root, 'data'), discover: async () => files.paths, engine: files.engine });
  try { await assert.rejects(second.sync(), /sincronização.*andamento/i); }
  finally { release(); await first; }
});

test('a temporary Mac font failure can reuse the last verified engine catalog', async context => {
  const files = await fixture(context);
  await files.sync.sync();
  files.paths.push(join(files.root, 'temporarily-unavailable.ttf'));
  await assert.rejects(files.sync.sync());
  const result = await files.sync.ensure();
  assert.ok(result.warning);
  assert.equal(files.installations, 1);
  files.resetEngine();
  await assert.rejects(files.sync.ensure());
});

test('each published catalog uses immutable font resource URLs without changing font family names', () => {
  const input = 'window["__fonts_files"] = ["0000", "0001"];\nwindow["__fonts_infos"] = [["Equity OT B",0,0,1,0]];';
  const result = versionFontCatalog(input, 'mac-catalog-123');
  assert.ok(result.includes('mac-catalog-123/0000'));
  assert.ok(result.includes('mac-catalog-123/0001'));
  assert.ok(result.includes('[["Equity OT B",0,0,1,0]]'));
  assert.throws(() => versionFontCatalog('invalid', 'mac-catalog-123'));
});
