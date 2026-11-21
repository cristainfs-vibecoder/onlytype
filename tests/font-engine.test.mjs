import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { DockerFonts } from '../server/fonts.mjs';

const execute = promisify(execFile);

async function fixture(context, failure) {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-font-engine-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const installed = join(root, 'onlyoffice');
  const translate = path => path.replaceAll('/var/www/onlyoffice', installed).replaceAll('/etc/nginx/includes', join(root, 'nginx'));
  const target = translate('/var/www/onlyoffice/Data/custom-fonts/mac-catalog');
  const documentserver = translate('/var/www/onlyoffice/documentserver');
  await mkdir(target, { recursive: true });
  await writeFile(join(target, 'old.otf'), 'fonte anterior');
  const parts = ['sdkjs/common/AllFonts.js', 'server/FileConverter/bin/AllFonts.js', 'server/FileConverter/bin/font_selection.bin', 'web-apps/apps/api/documents/api.js', '.mac-fonts-revision', '.mac-fonts-cache-revision', '.mac-fonts-catalog.sha256'];
  for (const part of parts) {
    await mkdir(dirname(join(documentserver, part)), { recursive: true });
    await writeFile(join(documentserver, part), `anterior:${part}`);
  }
  await mkdir(join(documentserver, 'fonts'));
  await mkdir(join(root, 'nginx'));
  await writeFile(join(root, 'nginx/ds-cache.conf'), 'cache anterior');
  await mkdir(join(documentserver, 'sdkjs/common/Images'));
  await writeFile(join(documentserver, 'sdkjs/common/Images/font.png'), 'imagem anterior');
  const directory = join(root, 'cache');
  await mkdir(directory);
  await writeFile(join(directory, 'new.otf'), 'fonte nova');
  class LocalEngine extends DockerFonts {
    async command(arguments_) {
      assert.equal(arguments_[0], 'cp');
      const source = translate(arguments_[1].replace(/^onlyoffice-desktop-test:/, ''));
      const destination = translate(arguments_[2].replace(/^onlyoffice-desktop-test:/, ''));
      await copyFile(source, destination);
      return { stdout: '' };
    }
    async shell(script) {
      let translated = translate(script);
      translated = translated.replace(/\/usr\/bin\/documentserver-flush-cache\.sh --hash '([^']+)'/g, (_, revision) => `printf '%s' '${revision}' > '${join(root, 'nginx/ds-cache.conf')}'; printf '%s' '${revision}' > '${join(documentserver, 'web-apps/apps/api/documents/api.js')}'`).replaceAll('/usr/sbin/nginx -s reload', 'true');
      if (failure === 'swap' && script.includes("/incoming' '/var/www/onlyoffice/Data/custom-fonts/mac-catalog'")) {
        translated = translated.replace(/^\s*mv [^\n]*\/incoming'[^\n]*$/m, 'false');
      }
      if (failure === 'commit' && script.includes("/committing'")) {
        translated = translated.replace(/^\s*mv [^\n]*\/AllFonts\.js'[^\n]*$/m, 'false');
      }
      if (failure === 'catalog' && script.includes("/committing'")) {
        translated = translated.replace(/(printf '%s' '[^']+' > '[^']+\/api\.js')/, `$1; printf '%s' 'converter reset' > '${join(documentserver, 'server/FileConverter/bin/AllFonts.js')}'`);
      }
      return execute('/bin/sh', ['-ec', translated], { maxBuffer: 65536 });
    }
    async generate(path) {
      const generated = translate(path);
      await writeFile(join(generated, 'AllFonts.js'), `window["__fonts_files"] = ["0000"];${this.catalogSuffix || ''}`);
      await writeFile(join(generated, 'ConverterFonts.js'), 'conversor novo');
      await writeFile(join(generated, 'font_selection.bin'), 'seleção nova');
      await writeFile(join(generated, 'fonts/0000'), this.fontPayload || 'arquivo web da fonte');
      await writeFile(join(generated, 'Images/font.png'), 'imagem nova');
    }
  }
  return { root, target, documentserver, parts, engine: new LocalEngine({ extensionStateRoot: new URL(`file://${root}/data/`) }), plan: { directory, files: ['new.otf'], revision: '1'.repeat(64) } };
}

for (const failure of ['swap', 'commit', 'catalog']) {
  test(`a ${failure} failure restores the previous source catalog and generated artifacts`, async context => {
    const files = await fixture(context, failure);
    await assert.rejects(files.engine.install(files.plan));
    assert.equal(await readFile(join(files.target, 'old.otf'), 'utf8'), 'fonte anterior');
    for (const part of files.parts) assert.equal(await readFile(join(files.documentserver, part), 'utf8'), `anterior:${part}`);
    assert.equal(await readFile(join(files.documentserver, 'sdkjs/common/Images/font.png'), 'utf8'), 'imagem anterior');
    assert.equal(await readFile(join(files.root, 'nginx/ds-cache.conf'), 'utf8'), 'cache anterior');
  });
}

test('a successful publication commits a namespaced catalog and matching revision markers', async context => {
  const files = await fixture(context);
  await files.engine.install(files.plan);
  assert.equal(await files.engine.revision(), files.plan.revision);
  const catalog = await readFile(join(files.documentserver, 'sdkjs/common/AllFonts.js'), 'utf8');
  const prefix = JSON.parse(catalog.match(/= (\[[^;]+\])/)[1])[0];
  assert.ok(prefix.startsWith(`mac-${files.plan.revision}-`));
  assert.equal(await readFile(join(files.documentserver, 'fonts', prefix), 'utf8'), 'arquivo web da fonte');
  await rm(files.target, { recursive: true });
  assert.equal(await files.engine.revision(), '', 'Perder o catálogo persistente invalida a revisão do motor');
});

test('a changed generated mapping gets a new font URL even when the Mac font revision stays the same', async context => {
  const files = await fixture(context);
  await files.engine.install(files.plan);
  const oldCatalog = await readFile(join(files.documentserver, 'sdkjs/common/AllFonts.js'), 'utf8');
  files.engine.catalogSuffix = '// a system font changed the generated file indices';
  files.engine.fontPayload = 'different font at the same generated numeric index';
  await files.engine.install(files.plan);
  const catalog = await readFile(join(files.documentserver, 'sdkjs/common/AllFonts.js'), 'utf8');
  const path = source => JSON.parse(source.match(/= (\[[^;]+\])/)[1])[0];
  assert.notEqual(path(catalog), path(oldCatalog));
  assert.equal(await readFile(join(files.documentserver, 'fonts', path(catalog)), 'utf8'), files.engine.fontPayload);
  assert.equal(await readFile(join(files.documentserver, 'fonts', path(oldCatalog)), 'utf8'), 'arquivo web da fonte');
  assert.equal(await files.engine.revision(), files.plan.revision);
});

for (const part of ['nginx/ds-cache.conf', 'onlyoffice/documentserver/web-apps/apps/api/documents/api.js']) {
  test(`resetting ${part} invalidates the published font revision`, async context => {
    const files = await fixture(context);
    await files.engine.install(files.plan);
    assert.equal(await files.engine.revision(), files.plan.revision);
    await writeFile(join(files.root, part), 'cache de outra versão');
    assert.equal(await files.engine.revision(), '');
  });
}

for (const part of ['sdkjs/common/AllFonts.js', 'server/FileConverter/bin/AllFonts.js', 'server/FileConverter/bin/font_selection.bin']) {
  test(`replacing ${part} with a nonempty catalog invalidates the font revision`, async context => {
    const files = await fixture(context);
    await files.engine.install(files.plan);
    assert.equal(await files.engine.revision(), files.plan.revision);
    const path = join(files.documentserver, part);
    const original = await readFile(path);
    const changed = Buffer.from(original);
    changed[changed.length - 1] ^= 1;
    await writeFile(path, changed);
    assert.equal(await files.engine.revision(), '', 'Version markers alone must not accept a changed converter catalog');
    await files.engine.install(files.plan);
    assert.equal(await files.engine.revision(), files.plan.revision, 'The existing publication must repair the catalog');
    assert.deepEqual(await readFile(path), original);
  });
}

test('a catalog without an integrity record is regenerated even if revision markers still match', async context => {
  const files = await fixture(context);
  await files.engine.install(files.plan);
  await rm(join(files.documentserver, '.mac-fonts-catalog.sha256'), { force: true });
  assert.equal(await files.engine.revision(), '');
});
