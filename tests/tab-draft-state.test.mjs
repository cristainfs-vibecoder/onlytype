import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { tabState, editTabChanges, removeTabChanges, inheritTabChanges, prepareTabForm } from '../extensions/style-editor/ui/src/tabs-state.js';

test('restoring a moved inherited tab also restores its original position', () => {
  const snapshot = {own:undefined,values:[{position:10,alignment:1,leader:0}],inherited:[{position:10,alignment:1,leader:0,source:{kind:'base',name:'Base'}}],types:{Left:1,Clear:0},leaders:{None:0}};
  const original=tabState(snapshot).values[0];
  const changes=editTabChanges(snapshot,[],original,{position:20,alignment:1,leader:0});
  const moved=tabState(snapshot,changes).values[0];
  const restored=tabState(snapshot,inheritTabChanges(changes,moved));
  assert.deepEqual(restored.values.map(row=>row.position),[10]);
  assert.equal(restored.values[0].source.name,'Base');
  assert.deepEqual(restored.removed,[]);
});

const snapshot = {
  types: { Clear: 2, Left: 8, Center: 1, Right: 7 }, leaders: { None: 4, Dot: 0, Hyphen: 2, Heavy: 1, Underscore: 5 },
  inherited: [{ position: 25.4, alignment: 8, leader: 0, source: { kind: 'base', name: 'Base' } }],
  values: [{ position: 25.4, alignment: 8, leader: 0, source: { kind: 'base', name: 'Base' } }],
};
test('the same pending form prepares a native delta for preview and Apply without changing its source', () => {
  const before = JSON.stringify(snapshot);
  const form = { pending: true, position: 25.4, editor: { position: 90, alignment: 'Right', leader: 'Hyphen' } };
  const operations = prepareTabForm(snapshot, [], form);
  const rows = tabState(snapshot, operations).values;
  assert.equal(rows.length, 1); assert.ok(Math.abs(rows[0].position - 31.75) < 1e-10);
  assert.deepEqual([rows[0].alignment, rows[0].leader], [7, 2]);
  assert.equal(JSON.stringify(snapshot), before);
  assert.equal(prepareTabForm(snapshot, [], { ...form, pending: false }), null);
  assert.throws(() => prepareTabForm(snapshot, [], { ...form, editor: { ...form.editor, position: NaN } }), /posição/);
  assert.throws(() => prepareTabForm(snapshot, [], { ...form, position: null, editor: { ...form.editor, position: 72 } }), /Já existe/);
});
test('draft removal hides an inherited stop and individual restoration reveals its complete native value', () => {
  const removed = removeTabChanges(snapshot, [], tabState(snapshot).values[0]);
  const state = tabState(snapshot, removed);
  assert.equal(state.values.length, 0);
  assert.equal(state.removed[0].position, 25.4);
  const restored = tabState(snapshot, inheritTabChanges(removed, 25.4));
  assert.equal(restored.values[0].leader, 0);
  assert.equal(restored.values[0].source.name, 'Base');
});
test('moving a newly added uncommitted stop never leaves phantom Clear entries', () => {
  let changes = editTabChanges(snapshot, [], null, { position: 50.8, alignment: 7, leader: 5 });
  const row = tabState(snapshot, changes).values.find(tab => tab.position === 50.8);
  changes = editTabChanges(snapshot, changes, row, { position: 76.2, alignment: 7, leader: 5 });
  const state = tabState(snapshot, changes);
  assert.deepEqual(state.values.map(tab => tab.position), [25.4, 76.2]);
  assert.equal(state.removed.length, 0);
  changes = removeTabChanges(snapshot, changes, state.values[1]);
  assert.equal(tabState(snapshot, changes).removed.length, 0);
  assert.equal(changes.length, 0);
});
test('successive moves of an inherited stop retain just its original exclusion and one final set', () => {
  let changes = editTabChanges(snapshot, [], tabState(snapshot).values[0], { position: 50.8, alignment: 8, leader: 0 });
  changes = editTabChanges(snapshot, changes, tabState(snapshot, changes).values[0], { position: 76.2, alignment: 8, leader: 0 });
  const state = tabState(snapshot, changes);
  assert.deepEqual(state.values.map(tab => tab.position), [76.2]);
  assert.deepEqual(state.removed.map(tab => tab.position), [25.4]);
  assert.equal(changes.filter(op => op.action === 'set').length, 1);
  assert.equal(changes.find(op => op.action === 'set').from, 25.4);
  assert.equal(JSON.stringify(snapshot).includes('76.2'), false);
});
