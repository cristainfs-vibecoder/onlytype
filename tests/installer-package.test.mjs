import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, copyFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createReleaseManifest, verifyReleaseManifest } from '../scripts/release-manifest.mjs';

test('an explicit MCP payload manifest covers code, layout and licenses', async t => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-mcp-manifest-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const files = ['tools/onlyoffice-mcp/server.mjs', 'server/paths.mjs', 'packaging-layout.json', 'licenses/fixture-LICENSE.txt'];
  for (const directory of ['tools/onlyoffice-mcp', 'server', 'licenses']) await mkdir(join(root, directory), { recursive: true });
  for (const file of files.slice(0, 2)) await copyFile(new URL('../' + file, import.meta.url), join(root, file));
  await writeFile(join(root, 'packaging-layout.json'), JSON.stringify({ flavor: 'production', packaged: true }));
  await writeFile(join(root, 'licenses/fixture-LICENSE.txt'), 'Fictitious dependency license for manifest verification.');
  const manifest = await createReleaseManifest({ productionRoot: root, files, baseCommit: 'fixture',
    releaseVersion: '0.1.0', build: 'fixture', architecture: 'arm64' });
  assert.equal(manifest.releaseVersion, '0.1.0');
  assert.equal(manifest.build, 'fixture');
  assert.deepEqual(manifest.files.map(file => file.path), files);
  assert.equal(await verifyReleaseManifest(manifest, root), true);
});
