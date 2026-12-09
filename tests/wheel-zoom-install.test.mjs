import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { loadWheelZoomAssets } from '../extensions/wheel-zoom/assets.mjs';

const manifest = JSON.parse(await readFile(new URL('../extensions/font-features/assets/manifest.json', import.meta.url)));

test('a controller source different from the build manifest is refused', async () => {
  const hashes = { ...manifest.sourceHashes, '../wheel-zoom/patch.mjs': '0'.repeat(64) };
  await assert.rejects(loadWheelZoomAssets(hashes), /hash mismatch: patch.mjs/);
});
