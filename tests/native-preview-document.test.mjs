import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativePreviewDocument, recalculateNativePreviewDocument, disposeNativePreviewDocument } from '../extensions/style-editor/ui/src/native-preview-document.js';

test('the auxiliary document uses native non-main construction, its own drawing callbacks and the scene managers', () => {
  let notifications = 0;
  const live = { Settings: { CompatibilityMode: 15 }, NumeralType: 2, UseTextShd: false, theme: { createDuplicate: () => ({ theme: true }) }, clrSchemeMap: { createDuplicate: () => ({ colors: true }) } };
  const drawing = { m_oLogicDocument: live, m_arrPages: ['live page'], OnEndRecalculate: () => notifications++ };
  live.GetDrawingDocument = () => drawing;
  const geometry = [];
  class Document {
    constructor(drawing, main) { assert.equal(main, false); this.DrawingDocument = drawing; this.Content = ['empty']; this.SectPr = { SetPageSize: (...args) => geometry.push(args), SetPageMargins: (...args) => geometry.push(args) }; }
    TurnOffSpellCheck() { this.spellingOff = true; }
  }
  const host = { Asc: { editor: { getLogicDocument: () => live } }, AscWord: { CDocument: Document } };
  const scene = { styles: {}, numbering: {} };
  const document = createNativePreviewDocument(host, scene, 93, 100, 5);
  assert.equal(document.Styles, scene.styles); assert.equal(scene.styles.LogicDocument, document); assert.equal(scene.numbering.LogicDocument, document);
  assert.equal(document.Settings.LogicDocument, document); assert.equal(document.Settings.CompatibilityMode, 15); assert.notEqual(document.Settings, live.Settings);
  assert.equal(document.NumeralType, 2); assert.equal(document.UseTextShd, false);
  assert.deepEqual(geometry, [[93, 100], [5, 5, 5, 5]]); assert.deepEqual(document.Content, []); assert.equal(document.spellingOff, true);
  document.DrawingDocument.OnEndRecalculate(); assert.equal(notifications, 0);
  assert.equal(drawing.m_oLogicDocument, live); assert.deepEqual(drawing.m_arrPages, ['live page']);
  assert.equal(host.Asc.editor.getLogicDocument(), live);
});

test('native pagination retains its own page decisions and restores the native synchronous flag', () => {
  const host = { NATIVE_EDITOR_ENJINE_SYNC_RECALC: 'prior' }, calls = [];
  const document = { Pages: Array(3), FullRecalc: { Continue: false }, UpdateAllSectionsInfo() { calls.push('sections'); }, RecalculateAllAtOnce(start, maximum) { assert.equal(host.NATIVE_EDITOR_ENJINE_SYNC_RECALC, true); calls.push([start, maximum]); } };
  assert.deepEqual(recalculateNativePreviewDocument(host, document, 2), { pages: 2, truncated: true });
  assert.equal(host.NATIVE_EDITOR_ENJINE_SYNC_RECALC, 'prior'); assert.deepEqual(calls, ['sections', [true, 2]]);
  document.Pages = Array(1);
  assert.deepEqual(recalculateNativePreviewDocument(host, document, 2), { pages: 1, truncated: false });
});

test('an interrupted native recalculation does not leave a synchronous flag behind', () => {
  const host = {}, document = { UpdateAllSectionsInfo() {}, RecalculateAllAtOnce() { throw Error('native failure'); } };
  assert.throws(() => recalculateNativePreviewDocument(host, document, 20), /native failure/);
  assert.equal(Object.hasOwn(host, 'NATIVE_EDITOR_ENJINE_SYNC_RECALC'), false);
});

test('disposing the auxiliary document clears only its timer handles in the owning host', () => {
  const cleared = [], document = { FullRecalc: { Id: 1 }, HdrFtrRecalc: { Id: 2 }, Statistics: { Id: 3, PagesId: 4 } };
  disposeNativePreviewDocument({ clearTimeout: id => cleared.push(id) }, document);
  assert.deepEqual(cleared, [1, 2, 3, 4]); assert.equal(document.FullRecalc.Id, null); assert.equal(document.Statistics.PagesId, null);
});
