import test from 'node:test';
import assert from 'node:assert/strict';
import { mergePropertyDraft, mergeLevelChanges, markerPatch, markerValues } from '../extensions/style-editor/ui/src/numbering-draft-state.js';
import { pointToMM } from '../extensions/style-editor/ui/src/paragraph-properties.js';

test('general controls retain their sibling metadata, including explicit false, zero and reset', () => {
  let draft = mergePropertyDraft({}, { styleMeta: { qFormat: false } });
  draft = mergePropertyDraft(draft, { styleMeta: { uiPriority: 0 } });
  draft = mergePropertyDraft(draft, { styleMeta: { next: { id: 'paragraph-id' } } });
  draft = mergePropertyDraft(draft, { styleMeta: { qFormat: null } });
  assert.deepEqual(draft.styleMeta, { qFormat: null, uiPriority: 0, next: { id: 'paragraph-id' } });
});

test('a later family reset replaces Latin slot edits while preserving hidden native leaves', () => {
  const original = { textNative: { 'RFonts.Ascii': { name: 'Minion 3' }, 'RFonts.CS': { theme: 'minorBidi' }, 'RFonts.Hint': 2, FontSizeCS: 17, BoldCS: false } };
  const reset = mergePropertyDraft(original, { fontFamily: null });
  assert.equal(reset.fontFamily, null);
  assert.deepEqual(reset.textNative, { 'RFonts.CS': { theme: 'minorBidi' }, 'RFonts.Hint': 2, FontSizeCS: 17, BoldCS: false });
  assert.deepEqual(original.textNative['RFonts.Ascii'], { name: 'Minion 3' });
  const laterSlot = mergePropertyDraft(reset, { textNative: { 'RFonts.Ascii': { name: 'Arial' } } });
  assert.equal(laterSlot.fontFamily, null);
  assert.deepEqual(laterSlot.textNative, { 'RFonts.CS': { theme: 'minorBidi' }, 'RFonts.Hint': 2, FontSizeCS: 17, BoldCS: false, 'RFonts.Ascii': { name: 'Arial' } });
});

test('basic text edits replace earlier edits to the same native leaf without clearing complex writing', () => {
  const result = mergePropertyDraft({ textNative: { FontSize: 18, FontSizeCS: 17, Bold: true, BoldCS: false } }, { fontSize: 24, bold: false });
  assert.deepEqual(result, { fontSize: 24, bold: false, textNative: { FontSizeCS: 17, BoldCS: false } });
  assert.deepEqual(mergePropertyDraft({ textNative: { 'RFonts.Ascii': { name: 'Arial' } } }, { fontFamily: null }), { fontFamily: null });
});

test('marker controls convert UI units to native points and millimetres without changing other properties', () => {
  const native = { FontSize: 12, Spacing: 2 * pointToMM, Position: -3 * pointToMM, VertAlign: 2, Bold: false, 'RFonts.Ascii': { theme: 'minorAscii', resolved: 'Arial' } };
  const values = markerValues(native);
  assert.equal(values.fontSize, 24); assert.equal(values.tracking, 40); assert.equal(values.position, -6); assert.equal(values.vertAlign, 'superscript'); assert.equal(values.fontFamily, 'Arial');
  assert.deepEqual(markerPatch({ fontSize: 28, tracking: -20, position: 4, bold: false, vertAlign: 'baseline' }), { textNative: { FontSize: 14, Spacing: -pointToMM, Position: 2 * pointToMM, Bold: false, VertAlign: 0 } });
  assert.deepEqual(markerPatch({ fontFamily: null }).textNative, { 'RFonts.Ascii': null, 'RFonts.HAnsi': null });
});

test('several controls accumulate deltas in their level and preserve other levels and colour components', () => {
  let changes = mergeLevelChanges([], { index: 2, properties: { textNative: { BoldCS: false }, textPaint: { theme: 'accent2' }, textShading: { base: { theme: 'bg2' } } } });
  changes = mergeLevelChanges(changes, { index: 0, start: 7 });
  changes = mergeLevelChanges(changes, { index: 2, properties: { textNative: { FontSizeCS: 14 }, textPaint: { tint: -.5 }, textShading: { foreground: { hex: '#123456' }, density: 37 } } });
  assert.deepEqual(changes.find(item => item.index === 2).properties, { textNative: { BoldCS: false, FontSizeCS: 14 }, textPaint: { theme: 'accent2', tint: -.5 }, textShading: { base: { theme: 'bg2' }, foreground: { hex: '#123456' }, density: 37 } });
  assert.deepEqual(changes.find(item => item.index === 0), { index: 0, start: 7 });
  changes = mergeLevelChanges(changes, { index: 2, properties: { textPaint: null, textShading: null } });
  assert.equal(changes.find(item => item.index === 2).properties.textPaint, null); assert.equal(changes.find(item => item.index === 2).properties.textShading, null);
});

test('table controls accumulate edits by area without losing false, zero or partial paints', () => {
  const original = { tableChanges: { firstRow: { bold: false, background: { base: { theme: 'accent2' } }, textColor: { theme: 'accent1' } }, lastRow: { margins: 0 } } };
  let draft = mergePropertyDraft(original, { tableChanges: { firstRow: { background: { foreground: { hex: '#123456' }, density: 50 }, textColor: { tint: .25 } } } });
  draft = mergePropertyDraft(draft, { tableChanges: { firstRow: { background: { base: { tint: -.5 } } }, wholeTable: { borders: 'none' } } });
  assert.deepEqual(draft.tableChanges, { firstRow: { bold: false, background: { base: { theme: 'accent2', tint: -.5 }, foreground: { hex: '#123456' }, density: 50 }, textColor: { theme: 'accent1', tint: .25 } }, lastRow: { margins: 0 }, wholeTable: { borders: 'none' } });
  assert.deepEqual(original.tableChanges, { firstRow: { bold: false, background: { base: { theme: 'accent2' } }, textColor: { theme: 'accent1' } }, lastRow: { margins: 0 } });
});

test('table resets discard only their property and a later edit starts a new partial paint', () => {
  let draft = mergePropertyDraft({ tableChanges: { firstRow: { background: { base: { hex: '#123456' }, density: 50 }, textColor: { theme: 'accent2', tint: .5 }, bold: false }, lastRow: { borders: 'single' } } }, { tableChanges: { firstRow: { background: null, textColor: null } } });
  assert.deepEqual(draft.tableChanges, { firstRow: { background: null, textColor: null, bold: false }, lastRow: { borders: 'single' } });
  draft = mergePropertyDraft(draft, { tableChanges: { firstRow: { background: { density: 0 }, textColor: { hex: '#abcdef' } } } });
  assert.deepEqual(draft.tableChanges, { firstRow: { background: { density: 0 }, textColor: { hex: '#abcdef' }, bold: false }, lastRow: { borders: 'single' } });
});

test('table side drafts compose stroke, width and theme color without dropping earlier edits',()=>{
 let draft=mergePropertyDraft({}, {tableChanges:{wholeTable:{'border.InsideH':{type:'single',size:1,paint:{theme:'accent2'}},tableBackground:{base:{theme:'accent1'}}}}});
 draft=mergePropertyDraft(draft,{tableChanges:{wholeTable:{'border.InsideH':{paint:{tint:.25}},tableBackground:{base:{tint:-.5}}}}});
 assert.deepEqual(draft.tableChanges.wholeTable['border.InsideH'],{type:'single',size:1,paint:{theme:'accent2',tint:.25}});
 assert.deepEqual(draft.tableChanges.wholeTable.tableBackground,{base:{theme:'accent1',tint:-.5}});
 draft=mergePropertyDraft(draft,{tableChanges:{wholeTable:{'border.InsideH':null}}});
 assert.equal(draft.tableChanges.wholeTable['border.InsideH'],null);
});
