import test from 'node:test';
import assert from 'node:assert/strict';
import { borderState, mergeBorderChanges } from '../extensions/style-editor/ui/src/border-state.js';

test('border draft composes paint leaves and separate sides without rewriting imported measures', () => {
  const original = { nativeValue: 2, type: 'imported', size: 10 * 25.4 / 72, space: 2, paint: { kind: 'theme', theme: 'accent1', tint: .25, mods: [{ name: 'wordTint', val: 191 }] } };
  const snapshot = { values: { 'Brd.Bottom': original }, sources: {}, inherited: {}, inheritedSources: {} };
  const delta = mergeBorderChanges({ Bottom: { paint: { theme: 'accent2' } } }, { Bottom: { paint: { tint: 0 } }, Left: { type: 'single' } });
  const state = borderState(snapshot, delta, () => '#123456');
  assert.deepEqual(delta.Bottom.paint, { theme: 'accent2', tint: 0 });
  assert.equal(state.values['Brd.Bottom'].size, original.size);
  assert.equal(state.values['Brd.Bottom'].type, 'imported');
  assert.equal(state.values['Brd.Bottom'].paint.theme, 'accent2');
  assert.equal(state.values['Brd.Left'].type, 'single');
  assert.equal(snapshot.values['Brd.Bottom'], original);
});
test('a whole-side reset restores its inherited value and origin, including explicit no border', () => {
  const inherited = { nativeValue: -1, type: 'none', size: .5 };
  const snapshot = { values: { 'Brd.Bottom': { type: 'single' } }, sources: {}, inherited: { 'Brd.Bottom': inherited }, inheritedSources: { 'Brd.Bottom': { kind: 'base', name: 'Base' } } };
  const state = borderState(snapshot, mergeBorderChanges({ Bottom: { size: 4 } }, { Bottom: null }));
  assert.equal(state.values['Brd.Bottom'], inherited);
  assert.equal(state.sources['Brd.Bottom'].name, 'Base');
});
