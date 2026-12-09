import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles('bin/onlyoffice-files');
import test from 'node:test';
import assert from 'node:assert/strict';
import { native } from '../server/files.mjs';

test('font features are discovered from the selected font face, without a font-specific registry', { skip }, async () => {
  const equity = await native('font-features', 'Equity OT A', '0', '0');
  const garamond = await native('font-features', 'EB Garamond', '0', '0');
  const serif = await native('font-features', 'Source Serif 4', '0', '0');
  assert.match(equity.postscript, /Equity/);
  assert.ok(equity.features.some(feature => feature.tag === 'ss02'));
  assert.ok(garamond.features.some(feature => feature.tag === 'pcap'));
  assert.ok(!equity.features.some(feature => feature.tag === 'pcap'));
  assert.ok(serif.features.some(feature => feature.tag === 'zero'));
  assert.ok(serif.features.some(feature => feature.tag === 'ss01' && /Bulgarian/i.test(feature.name)));
  assert.ok(serif.features.some(feature => feature.tag === 'aalt' && feature.options?.length > 1));
  for (const font of [equity, garamond, serif]) {
    assert.equal(new Set(font.features.map(feature => feature.tag)).size, font.features.length);
    assert.ok(font.features.every(feature => /^[a-z0-9]{4}$/.test(feature.tag)));
  }
});

test('unknown families and malformed font requests do not silently select a fallback font', { skip }, async () => {
  await assert.rejects(native('font-features', 'Missing Typeface 987654321', '0', '0'), { code: 'FONT_NOT_FOUND' });
  await assert.rejects(native('font-features', 'Equity OT A', 'yes', '0'), { code: 'INVALID_ARGUMENTS' });
});

test('feature discovery resolves distinct regular, bold and italic font faces', { skip }, async () => {
  const faces = await Promise.all([['0', '0'], ['1', '0'], ['0', '1']].map(([bold, italic]) => native('font-features', 'Equity OT A', bold, italic)));
  assert.equal(new Set(faces.map(face => face.postscript)).size, 3);
  assert.match(faces[1].style, /bold/i);
  assert.match(faces[2].style, /italic/i);
});
