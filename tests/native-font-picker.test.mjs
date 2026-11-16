import test from 'node:test';
import assert from 'node:assert/strict';
import { fontPickerRecords, fontPickerChoice, selectFontCandidate } from '../extensions/style-editor/ui/src/native-font-picker.js';

test('native font rows use editor previews and preserve inheritance, theme and missing values', () => {
  const catalog = [{ name: 'Arial', imgidx: 42, cloneid: 'recent' }, { name: 'Arial', imgidx: 9 }];
  const records = fontPickerRecords([
    { value: '__inherit__', label: 'Herdar', disabled: true },
    { value: 'theme:majorAscii', label: 'Cabeçalhos · Arial', nonFont: true },
    { value: 'font:Arial', label: 'Arial' },
    { value: 'font:Fonte importada', label: 'Fonte importada' }
  ], catalog, 'picker');
  assert.deepEqual(records.map(({ id, name, value, disabled, imgidx }) => [id, name, value, disabled, imgidx]), [
    ['picker-0', 'Herdar', '__inherit__', true, -1],
    ['picker-1', 'Cabeçalhos · Arial', 'theme:majorAscii', false, -1],
    ['picker-2', 'Arial', 'font:Arial', false, 9],
    ['picker-3', 'Fonte importada', 'font:Fonte importada', false, -1]
  ]);
  assert.equal(fontPickerChoice(records, { name: 'Arial', isNewFont: true }), undefined);
  assert.equal(fontPickerChoice(records, records[0]), undefined);
  assert.equal(fontPickerChoice(records, records[1]), 'theme:majorAscii');
  assert.equal(fontPickerChoice(records, records[2]), 'font:Arial');
});

test('a font can be found by a fragment without replacing the typed search', () => {
  const names = ['New Roman Alternate', 'Times New Roman'];
  let query = 'mes New';
  let selected;
  const combo = {
    getRawValue: () => query,
    getSelectedRecord: () => selected,
    store: { find: predicate => names.map(name => ({ get: key => key === 'name' ? name : undefined })).find(predicate) },
    _input: { val: value => { query = value; } }
  };
  const native = exact => {
    selected = names.find(name => exact ? name === query : name.startsWith(query));
  };

  assert.equal(selectFontCandidate(combo, native, false), true);
  assert.equal(selected, 'Times New Roman');
  assert.equal(query, 'mes New');

  query = 'New Roman';
  assert.equal(selectFontCandidate(combo, native, false), false);
  assert.equal(selected, 'New Roman Alternate');

  query = '';
  assert.equal(selectFontCandidate(combo, native, false), false);
  assert.equal(selected, undefined, 'an empty query must not select the first row');

  query = 'fonte inexistente';
  assert.equal(selectFontCandidate(combo, native, false), false);
  assert.equal(selected, undefined);
});
