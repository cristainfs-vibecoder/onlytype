import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Serialize2.js',
  'validation/sources/sdkjs/common/HistoryCommon.js',
  'validation/sources/sdkjs/word/Editor/DocumentChanges.js',
  'validation/sources/sdkjs/word/Editor/DocumentSettings.js',
  'validation/sources/sdkjs/word/api.js',
  'validation/sources/sdkjs/word/Editor/Document.js');
describe('grid-sdk', { skip }, async () => {
const sdk = new URL('../validation/sources/sdkjs/', import.meta.url);
const read = name => readFile(new URL(name, sdk), 'utf8');
const [serializer, history, changes, settings, apiSource, documentSource] = await Promise.all([
  read('word/Editor/Serialize2.js'), read('common/HistoryCommon.js'), read('word/Editor/DocumentChanges.js'),
  read('word/Editor/DocumentSettings.js'), read('word/api.js'), read('word/Editor/Document.js'),
]);
const plain = value => JSON.parse(JSON.stringify(value));

function fixture() {
  const undo = [];
  const c = { Asc: { DocumentView: { None: 0 } }, AscWord: { MathSettings: function () {}, SdtGlobalSettings: function () {}, SpecialFormsGlobalSettings: function () {}, ACTION_FLAGS: { UPDATE_UNDO_REDO: 16 } }, AscCommonWord: {},
    AscCommon: { changestype_Document_SectPr: 42, AddAndExecuteChange(change) { undo.push(change); change.Redo(); } }, asc_docs_api: function () {}, CDocument: function () {} };
  c.window = c;
  vm.createContext(c);
  vm.runInContext(history, c);
  vm.runInContext(changes, c);
  vm.runInContext(settings, c);
  const start = apiSource.indexOf('\tasc_docs_api.prototype.asc_getDrawingGrid =');
  const end = apiSource.indexOf('\n\t// auto-hyphenation', start);
  if (start >= 0 && end > start) vm.runInContext(apiSource.slice(start, end), c);
  const documentStart = documentSource.indexOf('CDocument.prototype.setDrawingGrid =');
  const documentEnd = documentSource.indexOf('CDocument.prototype.setConsecutiveHyphenLimit =', documentStart);
  if (documentStart >= 0 && documentEnd > documentStart) vm.runInContext(documentSource.slice(documentStart, documentEnd), c);
  const doc = Object.assign(new c.CDocument(), { repaints: 0, points: 0, finalizes: 0, locked: false,
    Redraw() { this.repaints++; },
    IsSelectionLocked(type) { assert.equal(type, 42); return this.locked; },
    StartAction(description, selection, flags) { assert.equal(description, c.AscDFH.historydescription_Document_SetDrawingGrid); assert.equal(flags, 16); this.points++; },
    FinalizeAction() { this.finalizes++; }, getDocumentSettings() { return this.Settings; }, GetApi() { return this.Api; } });
  doc.Settings = new c.AscWord.DocumentSettings(doc);
  const api = new c.asc_docs_api();
  api.private_GetLogicDocument = () => doc;
  api.canEdit = () => true;
  const events = [];
  api.sendEvent = (name, preferences, expected) => events.push({ name, value: api.asc_getDrawingGrid(), preferences, expected });
  doc.Api = api;
  return { c, doc, api, undo, events };
}

function serialization() {
  const c = { c_oSerConstants: { ReadOk: 0, ReadUnknown: 1 } };
  vm.createContext(c);
  const start = serializer.indexOf('var c_oSer_SettingsType =');
  vm.runInContext(serializer.slice(start, serializer.indexOf('var c_oDocProtect =', start)), c);
  const readerStart = serializer.indexOf('this.ReadSettingsContent = function');
  vm.runInContext(serializer.slice(readerStart, serializer.indexOf('this.ReadMathPr =', readerStart)), c);
  const writerStart = serializer.indexOf('let settings = oThis.Document.Settings;');
  const writerEnd = serializer.indexOf('// if (oThis.Document.Settings && null != oThis.Document.Settings.PrintTwoOnOne)', writerStart);
  vm.runInContext('this.write = function() { var oThis = this; ' + serializer.slice(writerStart, writerEnd) + '};', c);
  return c;
}

test('settings serializer round-trips the converter IDs 25–30, including zero and partial grids', () => {
  const c = serialization();
  for (const entries of [[[25, -40], [26, 250], [27, 80], [28, 420], [29, 0], [30, 127]], [[26, 180]], []]) {
    const doc = { Settings: {}, IsGutterAtTop: () => false, IsMirrorMargins: () => false };
    for (const [id, value] of entries) {
      assert.equal(c.ReadSettingsContent.call({ Document: doc, stream: { GetLong: () => value } }, id, 4), 0);
    }
    if (!entries.length) assert.equal(doc.Settings.drawingGrid, undefined);
    else if (entries.length === 1) assert.deepEqual(plain(doc.Settings.drawingGrid), { hSpacing: 180 });
    else assert.deepEqual(plain(doc.Settings.drawingGrid), { hOrigin: -40, hSpacing: 250, vOrigin: 80, vSpacing: 420, hEvery: 0, vEvery: 127 });
    const written = [];
    let current;
    c.write.call({ Document: doc, memory: { WriteLong(value) { written.push([current, value]); } }, bs: { WriteItem(id, callback) { current = id; callback(); } } });
    assert.deepEqual(written, entries);
  }
});

test('document setter owns one native history point and changes emit events on apply, undo, redo and remote load', () => {
  const { c, doc, api, undo, events } = fixture();
  assert.equal(typeof doc.setDrawingGrid, 'function');
  assert.equal(typeof api.asc_setDrawingGrid, 'function');
  assert.equal(api.asc_getDrawingGrid(), null);
  const value = { hSpacing: 250, vSpacing: 400, hEvery: 0, vEvery: 127, hOrigin: -20 };
  doc.setDrawingGrid(value);
  assert.equal(events.length, 1);
  assert.equal(events[0].name, 'asc_onDrawingGridChange');
  assert.equal(events[0].value.hSpacing, 250);
  value.hSpacing = 1;
  assert.equal(doc.points, 1);
  assert.equal(doc.finalizes, 1);
  assert.equal(undo.length, 1);
  assert.equal(doc.Settings.drawingGrid.hSpacing, 250);
  const copy = api.asc_getDrawingGrid(); copy.hSpacing = 2;
  assert.equal(api.asc_getDrawingGrid().hSpacing, 250);
  api.asc_setDrawingGrid(api.asc_getDrawingGrid());
  assert.equal(doc.points, 1);
  assert.equal(events.length, 1);
  const change = undo[0];
  assert.equal(change.IsNeedRecalculate(), false);
  const data = [];
  change.WriteToBinary({ WriteBool: x => data.push(x), WriteLong: x => data.push(x) });
  const restored = new c.AscDFH.changesFactory[change.Type](doc);
  restored.ReadFromBinary({ GetBool: () => data.shift(), GetLong: () => data.shift() });
  restored.Undo();
  assert.equal(api.asc_getDrawingGrid(), null);
  assert.equal(events.at(-1).value, null);
  restored.Load();
  assert.equal(events.length, 3);
  assert.equal(events.at(-1).value.hSpacing, 250);
  assert.deepEqual(plain(api.asc_getDrawingGrid()), { hSpacing: 250, vSpacing: 400, hEvery: 0, vEvery: 127, hOrigin: -20 });
  assert.equal(doc.repaints, 3);
  api.asc_setDrawingGrid({ vEvery: 0 });
  const partial = undo[1];
  partial.Undo();
  assert.equal(api.asc_getDrawingGrid().hSpacing, 250);
  partial.Redo();
  assert.deepEqual(plain(api.asc_getDrawingGrid()), { vEvery: 0 });
  assert.equal(events.length, 6);
  assert.equal(events.at(-2).value.hSpacing, 250);
  assert.deepEqual(plain(events.at(-1).value), { vEvery: 0 });
  doc.Api = null;
  assert.doesNotThrow(() => partial.Undo());
  assert.equal(events.length, 6);
});

test('grid API refuses view, restriction and locked settings without history or repaint', () => {
  for (const mode of ['view', 'restriction', 'locked']) {
    const { doc, api, undo } = fixture();
    assert.equal(typeof api.asc_setDrawingGrid, 'function');
    api.isViewMode = mode === 'view';
    api.canEdit = () => mode !== 'restriction';
    doc.locked = mode === 'locked';
    api.asc_setDrawingGrid({ hSpacing: 240 });
    assert.equal(api.asc_getDrawingGrid(), null);
    assert.equal(doc.points, 0);
    assert.equal(undo.length, 0);
    assert.equal(doc.repaints, 0);
  }
});

test('grid view preferences follow local native history without entering coediting changes', () => {
  const { c, api, events, doc, undo } = fixture();
  const before = { enabled: false, horizontal: 9 }, after = { enabled: true, horizontal: 18 };
  api.asc_setDrawingGrid({ hSpacing: 360 }, [before, after]);
  assert.equal(doc.points, 1);
  assert.deepEqual(events.at(-1).preferences, after);

  const change = undo[0];
  change.Undo();
  assert.equal(events.at(-1).value, null);
  assert.deepEqual(events.at(-1).preferences, before);
  assert.deepEqual(events.at(-1).expected, after);
  change.Redo();
  assert.equal(events.at(-1).value.hSpacing, 360);
  assert.deepEqual(events.at(-1).preferences, after);
  assert.deepEqual(events.at(-1).expected, before);
  change.CreateReverseChange().Redo();
  assert.equal(events.at(-1).value, null);
  assert.deepEqual(events.at(-1).preferences, before);

  const data = [];
  change.WriteToBinary({ WriteBool: value => data.push(value), WriteLong: value => data.push(value) });
  const received = new c.AscDFH.changesFactory[change.Type](doc);
  received.ReadFromBinary({ GetBool: () => data.shift(), GetLong: () => data.shift() });
  received.Load();
  assert.equal(events.at(-1).value.hSpacing, 360);
  assert.equal(events.at(-1).preferences, undefined);
  assert.deepEqual(data, []);
});


test('document setter ignores equal normalized keys and settings normalize empty values', () => {
  const { doc, api, undo } = fixture();
  assert.equal(typeof doc.setDrawingGrid, 'function');
  doc.setDrawingGrid({ hSpacing: undefined, ignored: 12 });
  assert.equal(doc.points, 0);
  doc.setDrawingGrid({ hEvery: 0, hSpacing: 240, ignored: 12 });
  assert.deepEqual(plain(api.asc_getDrawingGrid()), { hEvery: 0, hSpacing: 240 });
  doc.setDrawingGrid({ hSpacing: 240, hEvery: 0, vSpacing: undefined });
  assert.equal(doc.points, 1);
  doc.setDrawingGrid({ hSpacing: undefined });
  assert.equal(api.asc_getDrawingGrid(), null);
  assert.equal(doc.points, 2);
  assert.equal(undo.length, 2);
});

});
