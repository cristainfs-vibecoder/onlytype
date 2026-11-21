import { layout } from '../server/paths.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('a failed signature preserves the previous working application bundle', async t => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-desktop-build-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const output = join(root, 'Previous.app');
  await mkdir(join(output, 'Contents/MacOS'), { recursive: true });
  await writeFile(join(output, 'Contents/MacOS/onlyoffice-desktop'), 'working-binary');
  await writeFile(join(output, 'Contents/Info.plist'), 'working-manifest');
  const { buildDesktop } = await import('../scripts/desktop-bundle.mjs').catch(() => ({}));
  assert.equal(typeof buildDesktop, 'function');
  await assert.rejects(buildDesktop({ output, execute: async (program, args) => {
    if (program === '/usr/bin/xcrun') { await writeFile(args[args.indexOf('-o') + 1], 'new-binary'); return { stdout: '' }; }
    throw new Error('Signature failed');
  } }), /Signature failed/);
  assert.equal(await readFile(join(output, 'Contents/MacOS/onlyoffice-desktop'), 'utf8'), 'working-binary');
  assert.equal(await readFile(join(output, 'Contents/Info.plist'), 'utf8'), 'working-manifest');
});


test('the test bundle has its own exact name and declares DOCX without claiming the default', async t => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-desktop-identity-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const output = join(root, layout.desktopName + '.app');
  const { buildDesktop } = await import('../scripts/desktop-bundle.mjs');
  await buildDesktop({ output, execute: async (program, args) => {
    if (program === '/usr/bin/xcrun') await writeFile(args[args.indexOf('-o') + 1], 'binary');
    return { stdout: '' };
  } });
  const plist = await readFile(join(output, 'Contents/Info.plist'), 'utf8');
  assert.ok(plist.includes(`<key>CFBundleName</key><string>${layout.desktopName}</string>`));
  assert.ok(plist.includes(`<key>CFBundleDisplayName</key><string>${layout.desktopName}</string>`));
  assert.ok(plist.includes(`<key>CFBundleIdentifier</key><string>${layout.desktopBundleId}</string>`));
  assert.match(plist, /org.openxmlformats.wordprocessingml.document/);
  assert.match(plist, /<key>LSHandlerRank<\/key><string>Alternate<\/string>/);
  assert.match(plist, /<key>CFBundleTypeRole<\/key><string>Editor<\/string>/);
});
