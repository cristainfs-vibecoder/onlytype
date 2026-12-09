import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink, realpath, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertPortablePayload } from '../packaging/macos/desktop/portable-payload.mjs';
import { initializeBuilderFonts, builderFontLists } from '../desktop/builder-fonts.mjs';
import { digest } from '../desktop/files.mjs';

async function fixture(t) {
  // Real path: macOS temporary folders sit behind the /var -> /private/var alias.
  const root = await realpath(await mkdtemp(join(tmpdir(), 'package-portability-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'payload/runtime'), { recursive: true });
  await mkdir(join(root, 'scripts'));
  return root;
}
const identity = { home: '/home/build-user', username: 'build-user' };

test('package guard scans payload and scripts, including binary chunk boundaries and wide strings', async t => {
  const root = await fixture(t), roots = [join(root, 'payload'), join(root, 'scripts')];
  const file = join(root, 'payload/runtime/node');
  await writeFile(file, '/Users/admin/build/node');
  await assertPortablePayload(roots, identity); // No filename exemptions, only the current identity.
  for (const path of [identity.home, '/Users/' + identity.username]) {
    for (const encoding of ['utf8', 'utf16le', 'utf16be']) {
      const bytes = encoding === 'utf16be' ? Buffer.from(path, 'utf16le').swap16() : Buffer.from(path, encoding);
      for (const destination of [file, join(root, 'scripts/postinstall')]) {
        await writeFile(destination, Buffer.concat([Buffer.alloc(65532), bytes, Buffer.from('/private-build\0')]));
        await assert.rejects(assertPortablePayload(roots, identity), /Build-machine path in package/);
        await writeFile(destination, 'clean');
      }
    }
  }
  await assertPortablePayload(roots, identity);
});

test('package guard checks symlink text and rejects escaping links', async t => {
  const root = await fixture(t), payload = join(root, 'payload');
  await mkdir(join(payload, 'home/build-user'), { recursive: true });
  await writeFile(join(payload, 'home/build-user/target'), 'clean');
  await symlink('./home/build-user/target', join(payload, 'link'));
  await assert.rejects(assertPortablePayload([payload], identity), /Build-machine path in package/);
  await rm(join(payload, 'link'));
  await symlink('../scripts', join(payload, 'link'));
  await assert.rejects(assertPortablePayload([payload], identity), /Escaping bundle link/);
});

test('font initialization records the installed location and hashes every generated list', async t => {
  const root = await fixture(t), payload = join(root, 'payload');
  await mkdir(join(payload, 'builder/sdkjs/common'), { recursive: true });
  const original = { 'runtime/node': digest('runtime') };
  await writeFile(join(payload, 'payload-hashes.json'), JSON.stringify(original));
  const fonts = join(payload, 'builder/fonts');
  const hashes = await initializeBuilderFonts(payload, { execute: async (program, args) => {
    assert.equal(program, join(payload, 'builder/allfontsgen'));
    assert.ok(args.includes('--input=' + fonts + ';' + fonts));
    assert.ok(args.includes('--use-system=false'));
    for (const name of builderFontLists) await writeFile(join(payload, name), name.endsWith('fonts.log')
      ? 'ONLYOFFICE_FONTS_VERSION_15\n' + fonts + '/sample.ttf\n' + fonts + '/sample.ttf\n' : 'generated');
  } });
  assert.equal(hashes['runtime/node'], original['runtime/node']);
  for (const name of builderFontLists) assert.equal(hashes[name], digest(await readFile(join(payload, name))));
  assert.deepEqual(JSON.parse(await readFile(join(payload, 'payload-hashes.json'))), hashes);
  const before = await readFile(join(payload, 'payload-hashes.json'));
  await assert.rejects(initializeBuilderFonts(payload, { execute: async () => {
    await writeFile(join(payload, 'builder/sdkjs/common/fonts.log'), 'ONLYOFFICE_FONTS_VERSION_15\n/old-build/fonts/sample.ttf\n');
  } }), /installed fonts/);
  assert.deepEqual(await readFile(join(payload, 'payload-hashes.json')), before);
  await assert.rejects(initializeBuilderFonts(payload, { execute: async () => { throw Error('generator failed'); } }), /generator failed/);
});

test('installer verifies generated fonts and accepts both incoming and installed inventories on reapply', async t => {
  const { installerFixture } = await import('./fixtures/installer-race.mjs');
  const f = await installerFixture(t);
  await f.install();
  const installed = JSON.parse(await readFile(f.p.state));
  assert.equal((await stat(f.p.state)).mode & 0o777, 0o644, 'status and verificar read the state without sudo');
  assert.deepEqual(installed.sourcePayloadFiles, JSON.parse(await readFile(join(f.payload, 'payload-hashes.json'))));
  assert.deepEqual(installed.payloadFiles, JSON.parse(await readFile(join(f.p.payload, 'payload-hashes.json'))));
  for (const name of builderFontLists) assert.equal(installed.payloadFiles[name], digest(await readFile(join(f.p.payload, name))));
  assert.equal((await f.install({ action: 'verificar' })).verified, true);
  assert.equal((await f.install()).idempotent, true);
  assert.equal((await f.install({ payload: f.p.payload })).idempotent, true);
  await writeFile(join(f.p.payload, builderFontLists[0]), 'corrupted');
  await assert.rejects(f.install({ action: 'verificar' }), /hash|changed/i);
});

test('font generation failure rolls back the published payload before user setup', async t => {
  const { installerFixture } = await import('./fixtures/installer-race.mjs');
  const f = await installerFixture(t);
  await mkdir(f.p.payload, { recursive: true });
  await writeFile(join(f.p.payload, 'previous'), 'original');
  f.state.failFonts = true;
  await assert.rejects(f.install(), /Font generation failed/);
  assert.equal(await readFile(join(f.p.payload, 'previous'), 'utf8'), 'original');
  assert.equal(await readFile(join(f.p.app, 'Contents/Info.plist'), 'utf8'), 'official');
  assert.deepEqual(f.state.userActions, []);
  await assert.rejects(readFile(f.p.state), { code: 'ENOENT' });
  f.state.failFonts = false;
  assert.equal((await f.install()).verified, true);
});
