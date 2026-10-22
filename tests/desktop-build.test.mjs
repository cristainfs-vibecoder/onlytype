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
