import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import test from 'node:test';

const read = path => readFile(new URL('../' + path, import.meta.url));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

test('the built SDK keeps glyph masks in CPU canvases only in the native Mac app', async () => {
  const [sdk, manifest, patch] = await Promise.all([read('validation/engine-built/sdk-all.js'),
    read('extensions/font-features/assets/manifest.json').then(JSON.parse), read('extensions/viewport-render/glyph-canvas-sdkjs.patch')]);
  const source = sdk.toString();
  assert.equal(source.split('willReadFrequently:!0').length, 2);
  assert.ok(source.includes('desktopReady?this.m_oCanvas.getContext("2d",{willReadFrequently:!0})'));
  assert.equal(manifest.sourceHashes['../viewport-render/glyph-canvas-sdkjs.patch'], digest(patch));
  assert.equal(manifest.sdk['sdk-all.js'], digest(sdk));
});
