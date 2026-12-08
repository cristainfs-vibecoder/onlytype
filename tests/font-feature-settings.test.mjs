import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles('validation/sources/sdkjs/common/FontFeatures.js');
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

async function settings() {
  const context = { AscFonts: {} };
  context.window = context;
  const source = await readFile(new URL('../validation/sources/sdkjs/common/FontFeatures.js', import.meta.url), 'utf8');
  vm.runInNewContext(source, context);
  assert.equal(typeof context.AscFonts.FontFeatures?.normalize, 'function', 'The native SDK must provide validated feature settings');
  return context.AscFonts.FontFeatures;
}

test('feature settings accept generic OpenType tags, explicit off and numbered alternatives in a canonical order', { skip }, async () => {
  const api = await settings();
  assert.equal(api.normalize('ss02=1;cv17=3;liga=0'), 'cv17=3;liga=0;ss02=1');
  assert.equal(api.normalize(''), '');
  for (const value of ['ss02=1;ss02=0', 'toolong=1', 'ss02=-1', 'ss02=65536', 'ss02=1;__proto__=1', 'ss02=NaN']) {
    assert.throws(() => api.normalize(value), /feature/i);
  }
});

test('feature inheritance merges individual choices and an explicit default resets the inherited set', { skip }, async () => {
  const api = await settings();
  assert.equal(api.merge('frac=1;ss02=1', 'frac=0;zero=1'), 'frac=0;ss02=1;zero=1');
  assert.equal(api.merge('frac=1', ''), '');
  assert.equal(api.merge('frac=1', undefined), 'frac=1');
});
