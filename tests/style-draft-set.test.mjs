import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { switchBlocked, stashEntry, pendingStyleNames, orderForApply, applyResults } from '../extensions/style-editor/ui/src/style-draft-set.js';

const catalog = [{ id: 'c', name: 'Neto', base: 'b' }, { id: 'x', name: 'Outro' }, { id: 'b', name: 'Filho', base: 'a' }, { id: 'a', name: 'Base' }, { id: 'y', name: 'Último' }];
const entry = (name, draft = { bold: true }) => ({ snapshot: catalog.find(item => item.name === name), draft, tabPosition: 12, tabDraft: { position: 36 }, levelForm: { pending: false }, editingLevel: 2, numbering: {}, borderSide: 'Top', tableArea: 'wholeTable', active: 'font' });

test('stashing keeps entries with real changes and drops empty drafts', () => {
  const map = new Map(), saved = entry('Base');
  stashEntry(map, 'Base', saved);
  stashEntry(map, 'Filho', entry('Filho'));
  assert.equal(map.get('Base'), saved);
  map.delete('Base');
  assert.deepEqual([...map.keys()], ['Filho']);
  stashEntry(map, 'Filho', entry('Filho', {}));
  assert.equal(map.size, 0);
  stashEntry(map, 'Base', entry('Base', { bold: false }));
  assert.equal(map.size, 1);
});

test('creation, a new list and marker font editing block switching independently', () => {
  assert.equal(switchBlocked({}), false);
  for (const key of ['creating', 'newList', 'markerFontOpen']) assert.equal(switchBlocked({ [key]: true }), true);
});

test('pending names follow catalog order and include a dirty current style only once', () => {
  const map = new Map([['Base', entry('Base')], ['Neto', entry('Neto')]]);
  assert.deepEqual(pendingStyleNames(map, 'Filho', true, catalog), ['Neto', 'Filho', 'Base']);
  assert.deepEqual(pendingStyleNames(map, 'Base', true, catalog), ['Neto', 'Base']);
  assert.deepEqual(pendingStyleNames(map, 'Filho', false, catalog), ['Neto', 'Base']);
});

test('apply order is stable for unrelated styles and respects a three-style base chain', () => {
  const entries = ['Último', 'Neto', 'Base', 'Outro', 'Filho'].map(name => entry(name));
  assert.deepEqual(orderForApply(entries, catalog).map(item => item.snapshot.name), ['Outro', 'Base', 'Filho', 'Neto', 'Último']);
  assert.deepEqual(orderForApply([entry('Neto'), entry('Base')], catalog).map(item => item.snapshot.name), ['Base', 'Neto']);
  assert.deepEqual(orderForApply([entry('Filho'), entry('Outro')], catalog).map(item => item.snapshot.name), ['Outro', 'Filho']);
});

test('partial failures preserve failed entries and return applied rename identities', () => {
  const entries = [entry('Base'), entry('Filho'), entry('Outro')];
  const outcome = applyResults(entries, [{ name: 'Base', ok: true, appliedName: 'Nova base' }, { name: 'Filho', ok: false, error: 'Estilo mudou' }, { name: 'Outro', ok: false, error: 'Bloqueado' }]);
  assert.deepEqual(outcome.remaining, entries.slice(1));
  assert.equal(outcome.applied[0].appliedName, 'Nova base');
  assert.equal(outcome.message, 'Não foi possível aplicar Filho: Estilo mudou · Não foi possível aplicar Outro: Bloqueado');
  assert.equal(applyResults(entries, []).remaining.length, 3);
  assert.equal(applyResults(entries, entries.map(item => ({ name: item.snapshot.name, ok: true }))).message, '');
});

test('the native style window is non-modal and keeps its custom size and editing guard', async () => {
  const source = await readFile(new URL('../extensions/style-editor/ui/src/StylePanel.jsx', import.meta.url), 'utf8');
  assert.match(source, /isModal:\s*false/);
  assert.doesNotMatch(source, /isModal:\s*true/);
  assert.match(source, /isCustomWindow: true/);
  assert.match(source, /import \{ WINDOW_SIZE, WINDOW_MIN_WIDTH, readWindowState \} from '.\/native-window-state\.js';/);
  assert.match(source, /size: \[width, height\]/);
  assert.match(source, /if \(editing.current\) \{ if \(create\) setMessage\(t\('errors.closeStyleFirst'\)\); else if \(style\) editing.current.command\('styleDialogSwitch', \{ name: style.name \}\); return; \}/);
  assert.match(source, /editing.current\?\.command\('styleDialogRequestClose', \{\}\)/);
});
