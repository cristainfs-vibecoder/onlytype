import test from 'node:test';
import assert from 'node:assert/strict';
import { resourceCategories, resourcePage, inheritMarkerLigature } from '../extensions/style-editor/ui/src/marker-resources.js';

test('resource pages retain face availability and separate the five subjects', () => {
  const offered = 'liga clig onum lnum pnum tnum zero frac afrc ss01 cv01 kern'.split(' ').map(tag => ({ tag, name: tag }));
  assert.equal(resourceCategories.length, 5);
  assert.deepEqual(resourcePage(offered, 'numbers', 0).features.map(f => f.tag), ['onum','lnum','pnum','tnum','zero','frac']);
  assert.deepEqual(resourcePage(offered, 'numbers', 1).features.map(f => f.tag), ['afrc']);
  assert.deepEqual(resourcePage(offered, 'alternates', 0).features.map(f => f.tag), ['ss01']);
});

test('inheriting one ligature preserves other authored flags and imported features', () => {
  const result = inheritMarkerLigature(9, 'ss01=3;liga=0', 'ss01=3;liga=0', 'liga');
  assert.equal(result.textNative.Ligatures, null);
  assert.equal(result.fontFeatures, 'clig=0;dlig=1;hlig=0;ss01=3');
});
