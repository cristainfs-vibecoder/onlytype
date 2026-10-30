import test from 'node:test';
import assert from 'node:assert/strict';
import { nativePropertyState } from '../extensions/style-editor/ui/src/native-property-state.js';

test('native draft displays effective inherited values while retaining explicit false and automatic zero', () => {
  const snapshot = { values: { BoldCS: true, 'RFonts.Hint': 2, 'RFonts.CS': { theme: 'majorBidi', resolved: 'Heading' } }, inherited: { BoldCS: true, 'RFonts.CS': { name: 'Base' } }, sources: {}, inheritedSources: { 'RFonts.CS': { kind: 'base', name: 'Parent' } }, themeFonts: { minorBidi: 'Body' } };
  const original = JSON.stringify(snapshot);
  const state = nativePropertyState(snapshot, { BoldCS: false, 'RFonts.Hint': 0, 'RFonts.CS': { theme: 'minorBidi' } });
  assert.equal(state.values.BoldCS, false);
  assert.equal(state.values['RFonts.Hint'], 0);
  assert.equal(state.values['RFonts.CS'].resolved, 'Body');
  assert.equal(state.sources.BoldCS.kind, 'self');
  const restored = nativePropertyState(snapshot, { 'RFonts.CS': null });
  assert.equal(restored.values['RFonts.CS'].name, 'Base');
  assert.equal(restored.sources['RFonts.CS'].name, 'Parent');
  assert.equal(JSON.stringify(snapshot), original);
});
