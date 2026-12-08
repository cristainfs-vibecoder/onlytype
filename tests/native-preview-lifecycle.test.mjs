import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { renderNativePreview } from '../extensions/style-editor/ui/src/native-preview.js';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/History.js',
  'validation/sources/sdkjs/word/Editor/Paragraph/TextShaper.js');
describe('native-preview-lifecycle', { skip }, async () => {
const source = await readFile(new URL('../validation/sources/sdkjs/word/Editor/History.js', import.meta.url), 'utf8');
const add = source.slice(source.indexOf('\tAdd : function(_Class, Data)'), source.indexOf('\n\tUpdateDocumentPositions : function')).trim().replace(/^Add\s*:\s*/, '').replace(/,\s*$/, '');
const positions = source.slice(source.indexOf('\tUpdateDocumentPositions : function'), source.indexOf('\n    RecalcData_Add : function')).trim().replace(/^UpdateDocumentPositions\s*:\s*/, '').replace(/,\s*$/, '');

const shaperSource = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Paragraph/TextShaper.js', import.meta.url), 'utf8');
const initShaper = vm.runInNewContext('(' + shaperSource.slice(shaperSource.indexOf('CParagraphTextShaper.prototype.Init = function'), shaperSource.indexOf('CParagraphTextShaper.prototype.GetCodePoint = function')).replace(/^CParagraphTextShaper\.prototype\.Init = /, '').trim().replace(/;$/, '') + ')', { Asc: { LigaturesType: { None: 0 } } });

for (const initialTracking of [1, 0]) test(`preview never registers transient content and restores native state after failure (tracking=${initialTracking})`, () => {
  const liveEntry = {}, registry = { live: liveEntry };
  const coediting = { tracking: initialTracking, StopTrackingPositions() { --this.tracking; }, StartTrackingPositions() { ++this.tracking; }, IsTrackingPositions() { return this.tracking > 0; }, Add_NewDC(value) { registry.preview = value; }, Update_DocumentPositionsOnAdd() {} };
  const common = { CollaborativeEditing: coediting, AscBrowser: {}, g_dKoef_pix_to_mm: 1, g_oIdCounter: { IsLoad: () => false }, CContentChangesElement: class {} };
  const history = { CanAddChanges: () => false, CollaborativeEditing: coediting, UpdateDocumentPositions: vm.runInNewContext('(' + positions + ')', { AscCommon: common }) };
  history.Add = vm.runInNewContext('(' + add + ')');
  let historyDepth = 0;
  const drawing = {}, pool = { draw: [{ graphics: 'live canvas' }], wrap: [], endInfo: [] };
  const live = { GetDrawingDocument: () => drawing, StartNoHistoryMode() { ++historyDepth; return {}; }, EndNoHistoryMode() { --historyDepth; } };
  const host = { Asc: { editor: { getLogicDocument: () => live, ShowParaMarks: true } }, AscCommon: common, AscWord: { ParagraphStatePool: pool } };
  const captured = [];
  host.AscWord.CDocument = class {
    constructor() {
      const transient = { Add_ContentChanges() {} };
      history.Add({ GetClass: () => transient, IsContentChange: () => true, IsAdd: () => true, GetItemsCount: () => 1 });
      captured.push(host.AscWord.ParagraphStatePool);
      host.AscWord.ParagraphStatePool.draw.push({ graphics: 'preview canvas' });
      throw Error('layout interrupted');
    }
  };
  assert.throws(() => renderNativePreview(host, {}, { styles: {}, numbering: {} }), /layout interrupted/);
  assert.deepEqual(Object.keys(registry), ['live']);
  assert.equal(registry.live, liveEntry);
  assert.equal(coediting.tracking, initialTracking);
  assert.equal(historyDepth, 0);
  assert.equal(host.Asc.editor.ShowParaMarks, true);
  assert.equal(host.AscWord.ParagraphStatePool, pool);
  assert.deepEqual(pool.draw, [{ graphics: 'live canvas' }]);
  assert.notEqual(captured[0], pool);
});

for (const shapedOwner of ['preview', 'live', 'failed-reset']) test(`a font-loading return releases only the preview text shaper and restores native state (owner=${shapedOwner})`, () => {
  let tracking = 1, historyDepth = 0;
  const cleared = [], pool = { draw: [], wrap: [], endInfo: [] }, drawing = {};
  const live = { GetDrawingDocument: () => drawing, StartNoHistoryMode() { ++historyDepth; return {}; }, EndNoHistoryMode() { --historyDepth; }, Settings: {}, theme: { createDuplicate: () => ({ themeElements: { fontScheme: {} } }) }, clrSchemeMap: { createDuplicate: () => ({}) } };
  const host = { clearTimeout: id => cleared.push(id), Asc: { editor: { getLogicDocument: () => live, ShowParaMarks: true } }, AscCommon: { CollaborativeEditing: { StopTrackingPositions() { --tracking; }, StartTrackingPositions() { ++tracking; } }, AscBrowser: {}, g_dKoef_pix_to_mm: 1, g_font_loader: { CheckFontsNeedLoading: () => true } }, AscFonts: { FontPickerByCharacter: { checkTextLight() {}, extendFonts() {} } }, AscWord: { ParagraphStatePool: pool } };
  const shaper = host.AscWord.ParagraphTextShaper = { Init: initShaper, Buffer: ['preview text'], ClearBuffer() { if (shapedOwner === 'failed-reset') throw Error('native reset failed'); this.Buffer.length = 0; } };
  let retainedParagraph;
  host.AscWord.CDocument = class {
    constructor() { retainedParagraph = { GetLogicDocument: () => shapedOwner === 'live' ? live : this }; shaper.Paragraph = retainedParagraph; shaper.Parent = retainedParagraph; assert.equal(tracking, 0); this.Content = []; this.SectPr = { SetPageSize() {}, SetPageMargins() {} }; this.FullRecalc = { Id: 1 }; this.HdrFtrRecalc = { Id: 2 }; this.Statistics = { Id: 3, PagesId: 4 }; }
    TurnOffSpellCheck() {}
    Get_Theme() { return this.theme; }
  };
  const render = () => renderNativePreview(host, {}, { styles: {}, numbering: {}, rows: [] });
  if (shapedOwner === 'failed-reset') assert.throws(render, /native reset failed/);
  else assert.deepEqual(render(), { fontsNeeded: [] });
  assert.equal(tracking, 1); assert.equal(historyDepth, 0);
  assert.equal(host.Asc.editor.ShowParaMarks, true);
  assert.equal(host.AscWord.ParagraphStatePool, pool);
  assert.deepEqual(cleared, [1, 2, 3, 4]);
  assert.equal(shaper.Paragraph, shapedOwner === 'live' ? retainedParagraph : null);
  assert.equal(shaper.Parent, shapedOwner === 'live' ? retainedParagraph : null);
  assert.equal(shaper.Buffer.length, shapedOwner === 'preview' ? 0 : 1);
});

});
