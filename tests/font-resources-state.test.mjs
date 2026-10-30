import test from 'node:test';
import assert from 'node:assert/strict';
import * as features from '../extensions/style-editor/ui/src/font-features.js';

test('the four ligature preferences cover every native mask and explicit tags override only their bit', () => {
  for (let mask = 0; mask < 16; mask++) {
    const state = features.ligaturePreferences(mask, 'clig=0;hlig=1;ss02=1');
    assert.equal(state.liga, Boolean(mask & 1));
    assert.equal(state.clig, false);
    assert.equal(state.dlig, Boolean(mask & 8));
    assert.equal(state.hlig, true);
    for (const [tag, bit] of [['liga', 1], ['clig', 2], ['dlig', 8], ['hlig', 4]]) {
      const patch = features.changeLigature(mask, undefined, undefined, tag, !(mask & bit));
      assert.equal(patch.textNative.Ligatures, mask ^ bit);
      assert.equal('fontFeatures' in patch, false, 'native flags do not add redundant extension tags');
    }
  }
  assert.deepEqual(features.changeLigature(0, 'liga=0', 'ss02=1', 'liga', true), { textNative: { Ligatures: 1 }, fontFeatures: 'liga=1;ss02=1' });
  assert.deepEqual(features.changeLigature(15, 'hlig=1', 'zero=0', 'hlig', false), { textNative: { Ligatures: 11 }, fontFeatures: 'hlig=0;zero=0' });
  assert.deepEqual(features.changeLigature(0, 'liga=1', 'zero=0', 'liga', true), { textNative: { Ligatures: 1 } });
});

test('ligature group reset removes only its own four tags and mask, keeping other features and explicit empty defaults', () => {
  assert.deepEqual(features.inheritLigatures('liga=0;clig=1;dlig=1;hlig=0;ss02=1;zero=0'), { textNative: { Ligatures: null }, fontFeatures: 'ss02=1;zero=0' });
  assert.deepEqual(features.inheritLigatures('liga=0'), { textNative: { Ligatures: null }, fontFeatures: null });
  assert.deepEqual(features.inheritLigatures('ss02=1'), { textNative: { Ligatures: null } });
  assert.deepEqual(features.inheritLigatures(''), { textNative: { Ligatures: null } });
});

test('font catalog query resolves each script and complex B/I independently without changing text properties', () => {
  const values = { 'RFonts.Ascii': { name: 'Latin' }, 'RFonts.HAnsi': { name: 'Supplement' }, 'RFonts.EastAsia': { theme: 'minorEastAsia', resolved: 'Theme CJK' }, 'RFonts.CS': { theme: 'majorBidi', resolved: 'Theme CS' }, Bold: true, Italic: false, BoldCS: false, ItalicCS: true };
  const before = JSON.stringify(values);
  assert.deepEqual(features.fontQueryFace(values, 'Ascii'), { family: 'Latin', bold: true, italic: false });
  assert.deepEqual(features.fontQueryFace(values, 'HAnsi'), { family: 'Supplement', bold: true, italic: false });
  assert.deepEqual(features.fontQueryFace(values, 'EastAsia'), { family: 'Theme CJK', bold: true, italic: false });
  assert.deepEqual(features.fontQueryFace(values, 'CS'), { family: 'Theme CS', bold: false, italic: true });
  assert.equal(JSON.stringify(values), before);
  assert.equal(features.mixedFontFamilies(values), true);
  assert.equal(features.mixedFontFamilies(Object.fromEntries(['Ascii', 'HAnsi', 'EastAsia', 'CS'].map(slot => ['RFonts.' + slot, { name: 'Uniform' }]))), false);
});

test('resource choices display their compiled value and localize generic character variants', () => {
  assert.equal(features.featureLabel({ tag: 'cv07', name: 'Character Variant 7' }), 'Alternativa de caractere 7');
  const options = features.featureOptions({ tag: 'ss02' }, 'ss02=0', 'ss02=1');
  assert.ok(options.some(option => option.value === '0'));
  assert.equal(options.some(option => /Herdado/.test(option.label) || option.value === 'inherit' || option.value === 'fontDefault'), false);
  assert.ok(features.featureOptions({ tag: 'ss02' }, undefined, undefined).some(option => option.value === 'fontDefault' && option.disabled));
});

test('known binary resources use toggles even when the catalog lists both states', () => {
  const binary = { tag: 'calt', options: [{ value: 0, name: 'Off' }, { value: 1, name: 'On' }] };
  assert.equal(features.featureToggleValue(binary, 0), false);
  assert.equal(features.featureToggleValue(binary, 1), true);
  assert.equal(features.featureToggleValue({ tag: 'c2sc', options: [{ value: 1 }] }, 0), false);
  assert.equal(features.featureToggleValue({ tag: 'ccmp' }, 1), true);
  assert.equal(features.featureToggleValue(binary, undefined), undefined, 'absence is not false');
  assert.equal(features.featureToggleValue(binary, 2), undefined, 'unknown imported values remain selectable');
  assert.equal(features.featureToggleValue({ tag: 'aalt', options: [{ value: 1 }, { value: 2 }] }, 1), undefined);
  assert.equal(features.featureToggleValue({ tag: 'cv01', options: [{ value: 2 }] }, 0), undefined);
});
