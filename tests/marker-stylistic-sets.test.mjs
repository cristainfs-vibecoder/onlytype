import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles('bin/onlyoffice-files');
import test from 'node:test';
import assert from 'node:assert/strict';
import { native } from '../server/files.mjs';
import { editableFeature, inheritEditableFeatures } from '../extensions/style-editor/ui/src/brazil-authoring.js';
import { resourcePage } from '../extensions/style-editor/ui/src/marker-resources.js';
import { changeFeature, featureLabel } from '../extensions/style-editor/ui/src/font-features.js';

test('the real Equity bold face offers its tall-figure set in marker alternatives', { skip }, async () => {
  const catalog = await native('font-features', 'Equity OT A', '1', '0');
  const tall = catalog.features.find(feature => feature.tag === 'ss02');
  assert.ok(tall, 'the installed face must actually report ss02');
  const first = resourcePage(catalog.features, 'alternates', 0);
  const offered = Array.from({ length: first.pages }, (_, page) => resourcePage(catalog.features, 'alternates', page).features).flat();
  assert.ok(offered.some(feature => feature.tag === 'ss02'), 'the reported set must not disappear from the marker UI');
  assert.equal(featureLabel(tall), 'Conjunto estilístico 2');
  assert.equal(changeFeature(null, 'ss02', '1'), 'ss02=1');
});

test('optional sets paginate without inventing unavailable choices or exposing structural tags', () => {
  const catalog = ['salt', 'ss20', 'ss02', 'ss01', 'ss19', 'ss03', 'ss07', 'ss08', 'ss00', 'ss21', 'cv01', 'rlig'].map(tag => ({ tag, name: tag }));
  assert.deepEqual(resourcePage(catalog, 'alternates', 0).features.map(feature => feature.tag), ['salt', 'ss01', 'ss02', 'ss03', 'ss07', 'ss08']);
  assert.deepEqual(resourcePage(catalog, 'alternates', 1).features.map(feature => feature.tag), ['ss19', 'ss20']);
  assert.equal(resourcePage(catalog, 'alternates', 1).count, 8);
  for (const tag of ['ss00', 'ss21', 'cv00', 'cv100', 'rlig']) assert.equal(editableFeature({ tag }), false, tag);
});

test('following the queried face removes only its offered optional sets', () => {
  assert.deepEqual(inheritEditableFeatures('ss02=1;ss07=0;cv01=2;HOPE=1', ['ss02', 'cv01']), {
    fontFeatures: 'HOPE=1;cv01=2;ss07=0', textNative: { Ligatures: null },
  });
});

test('character variants with numeric selectors stay preserved without becoming binary marker choices', () => {
  const catalog = [{ tag: 'cv01', options: [{ value: 2, name: 'Alternate two' }] }, { tag: 'ss02', options: [{ value: 1 }] }];
  assert.deepEqual(resourcePage(catalog, 'alternates', 0).features.map(feature => feature.tag), ['ss02']);
});
