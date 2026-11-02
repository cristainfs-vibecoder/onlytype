import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { stylePageAllowed } from '../extensions/style-editor/ui/src/style-pages.js';

const source = await readFile(new URL('../extensions/style-editor/ui/src/App.jsx', import.meta.url), 'utf8');
const changeStyleSource = source.slice(source.indexOf('  const changeStyle = async name => {'), source.indexOf('  const apply = async finish => {'));

async function selectStyle(active, type) {
  const state = { active, snapshot: null, numbering: null };
  const context = {
    active, dirty: false, load: async () => ({ name: 'Destino', type, catalog: [] }),
    setActive: value => { state.active = value; },
    setSnapshot: value => { state.snapshot = value; },
    setNumbering: value => { state.numbering = value; },
    setBusy() {}, setDraft() {}, setMessage() {}, setTabPosition() {},
    setTabPending() {}, setLevelForm() {}, setEditingLevel() {}, setBorderSide() {}, setTableArea() {}, stylePageAllowed,
    emptyLevelForm: () => ({}), window: { parent: {}, readNumbering() {} },
    readStyleData: () => ({ lists: [], current: null }),
  };
  const changeStyle = runInNewContext(`${changeStyleSource}\nchangeStyle`, context);
  await changeStyle('Destino');
  assert.equal(state.snapshot.type, type);
  return state;
}

test('switching from a table panel to a paragraph style selects an available panel', async () => {
  assert.equal((await selectStyle('table', 'paragraph')).active, 'general');
});

test('switching between table styles preserves the available table panel', async () => {
  assert.equal((await selectStyle('table', 'table')).active, 'table');
});

test('switching style preserves valid font and numbering panels', async () => {
  assert.equal((await selectStyle('font', 'character')).active, 'font');
  const numbered = await selectStyle('numbering', 'paragraph');
  assert.equal(numbered.active, 'numbering');
  // The snapshot effect performs the native read once, after style selection.
  assert.equal(numbered.numbering, null);
});
