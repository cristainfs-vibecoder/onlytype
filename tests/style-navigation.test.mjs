import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { stylePageAllowed } from '../extensions/style-editor/ui/src/style-pages.js';
import { switchBlocked, stashEntry } from '../extensions/style-editor/ui/src/style-draft-set.js';

const source = await readFile(new URL('../extensions/style-editor/ui/src/App.jsx', import.meta.url), 'utf8');
const changeStyleSource = source.slice(source.indexOf('  const changeStyle = async name => {'), source.indexOf('  const apply = async finish => {'));
const numberingEffectSource = source.slice(source.indexOf("  useEffect(() => {\n    const restoring = restoringEntry.current;"), source.indexOf('  const activate = async id => {'));

function numberingNavigation() {
  const context = {
    snapshot: { id: 'style', name: 'Estilo' }, editingType: 'paragraph', creatingStyle: false, restoringEntry: { current: false }, keepLevelAfterRefresh: { current: null },
    numbering: null, draft: {}, editingLevel: 0, active: 'numbering',
    window: { parent: {}, readNumbering() {} },
    readStyleData: () => ({ lists: [{ id: 'list' }], current: { id: 'list', level: 0 } }),
    useEffect: effect => effect(), setMessage: message => { throw Error(message); },
    setNumbering: lists => { context.numbering = lists; },
    setEditingLevel: level => { context.editingLevel = level; },
  };
  return { context, refresh: () => runInNewContext(numberingEffectSource, { ...context }) };
}

test('refreshing the snapshot after Apply preserves the numbering level being edited', () => {
  const { context, refresh } = numberingNavigation();
  refresh();
  context.editingLevel = 2;
  context.snapshot = { ...context.snapshot, definition: 'applied' };
  refresh();
  assert.equal(context.editingLevel, 2);
});

test('loading a different style starts at its bound numbering level', () => {
  const { context, refresh } = numberingNavigation();
  refresh();
  context.editingLevel = 2;
  context.numbering = null; // changeStyle clears the old style's list data.
  context.snapshot = { id: 'destination', name: 'Destino' };
  context.readStyleData = () => ({ lists: [{ id: 'other-list' }], current: { id: 'other-list', level: 4 } });
  refresh();
  assert.equal(context.editingLevel, 4);
});

async function selectStyle(active, type) {
  const state = { active, snapshot: null, numbering: null };
  const context = {
    active, dirty: false, busy: false, creatingStyle: false, markerFontOpen: false, draft: {}, snapshot: { name: 'Origem' },
    drafts: { current: new Map() }, restoringEntry: { current: false }, keepLevelAfterRefresh: { current: null }, hostRequests: { current: {} }, close() {}, switchBlocked, stashEntry,
    currentEntry: () => ({ draft: {} }), resetDraft() { state.numbering = null; }, setNumberingView() {},
    load: async () => ({ name: 'Destino', type, catalog: [] }),
    setActive: value => { state.active = value; },
    setSnapshot: value => { state.snapshot = value; },
    setNumbering: value => { state.numbering = value; },
    setBusy() {}, setDraft() {}, setMessage() {}, setTabPosition() {},
    setTabPending() {}, setLevelForm() {}, setEditingLevel() {}, setBorderSide() {}, setTableArea() {}, stylePageAllowed,
    emptyLevelForm: () => ({}), window: { parent: {}, readNumbering() {} },
    readStyleData: () => ({ lists: [], current: null }),
    lastLineValidation: '', collapsedRef: { current: false }, collapseWindow() {},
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
