import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/word/Editor/Styles/para-spacing.js',
  'validation/sources/sdkjs/word/Editor/Paragraph.js');
describe('style-hyphenation', { skip }, async () => {
const root = new URL('../', import.meta.url);
const source = await readFile(new URL('validation/sources/sdkjs/word/Editor/Styles.js', root), 'utf8');
const spacing = await readFile(new URL('validation/sources/sdkjs/word/Editor/Styles/para-spacing.js', root), 'utf8');
const paragraph = await readFile(new URL('validation/sources/sdkjs/word/Editor/Paragraph.js', root), 'utf8');
const commands = await readFile(new URL('extensions/style-editor/plugin/commands.js', root), 'utf8');
const namespace = () => new Proxy(function () {}, { get: (target, key) => key in target ? target[key] : namespace() });
function fixture() {
  const c = { Asc: { LigaturesType: { None: 0 } }, AscWord: {}, AscCommon: namespace(), AscFormat: namespace(), AscFonts: {}, g_dKoef_pt_to_mm: 25.4 / 72 };
  c.window = c; vm.createContext(c);
  vm.runInContext(source.slice(source.indexOf('function CDocumentColor('), source.indexOf('function CParaTab(')), c);
  vm.runInContext(spacing, c);
  vm.runInContext(source.slice(source.indexOf('function CParaTab('), source.indexOf('CParaPr.prototype.InitDefault =')), c);
  for (const name of ['Set_FromObject', 'Compare', 'Write_ToBinary', 'Read_FromBinary', 'Is_Equal', 'GetDiff', 'Is_Empty']) {
    const start = source.indexOf('CParaPr.prototype.' + name + ' =');
    const end = source.indexOf('\nCParaPr.prototype.', start + 1);
    vm.runInContext(source.slice(start, end), c);
  }
  return c;
}
test('style paragraph suppression has native tri-state copy, inheritance and explicit false override', () => {
  const { CParaPr } = fixture();
  const base = new CParaPr(); base.SuppressAutoHyphens = true;
  const child = new CParaPr(); const inherited = base.Copy(); inherited.Merge(child);
  assert.equal(inherited.SuppressAutoHyphens, true);
  child.SuppressAutoHyphens = false; inherited.Merge(child);
  assert.equal(inherited.SuppressAutoHyphens, false);
  const reset = new CParaPr(); reset.Set_FromObject({ SuppressAutoHyphens: false });
  assert.equal(reset.SuppressAutoHyphens, false);
  assert.equal(new CParaPr().SuppressAutoHyphens, undefined);
});
test('native paragraph history binary preserves absent, true and false', () => {
  const { CParaPr } = fixture();
  for (const value of [undefined, true, false]) {
    const p = new CParaPr(); p.SuppressAutoHyphens = value;
    let pos = 0; const cells = [];
    const writer = { GetCurPosition: () => pos, Skip: n => { pos += n; }, Seek: n => { pos = n; }, WriteLong: n => { cells[pos] = n; pos += 4; }, WriteBool: v => { cells[pos++] = v; } };
    p.Write_ToBinary(writer); pos = 0;
    const result = new CParaPr(); result.Read_FromBinary({ GetLong: () => { const n = cells[pos]; pos += 4; return n; }, GetBool: () => cells[pos++] });
    assert.equal(result.SuppressAutoHyphens, value);
  }
});
test('layout suppression respects compiled property and never enables global hyphenation', () => {
  const start = paragraph.indexOf('Paragraph.prototype.isAutoHyphenation =');
  const fn = vm.runInNewContext('(' + paragraph.slice(start, paragraph.indexOf('\n};', start) + 2).slice('Paragraph.prototype.isAutoHyphenation ='.length) + ')');
  for (const global of [true, false]) for (const suppress of [undefined, true, false]) {
    const p = { GetLogicDocument: () => ({ IsDocumentEditor: () => true, GetDocumentSettings: () => ({ isAutoHyphenation: () => global }) }), Get_CompiledPr2: () => ({ ParaPr: { SuppressAutoHyphens: suppress } }) };
    assert.equal(fn.call(p), global && suppress !== true);
  }
});
test('style command accepts suppression false and restores native inheritance without changing unrelated properties', () => {
  const { CParaPr } = fixture(); let stored = new CParaPr(); stored.KeepNext = true;
  const style = { GetType: () => 'paragraph', ToJSON: () => '{}', Style: { Get_Id: () => 'test', Get_Type: () => 1 }, GetTextPr: () => ({}), GetParaPr: () => ({ ParaPr: stored.Copy() }), SetParaPr: p => { stored = p.ParaPr.Copy(); } };
  const Api = { GetDocument: () => ({ GetStyle: () => style }), CreateParaPr: () => ({ ParaPr: new CParaPr() }), CreateTextPr: () => ({ TextPr: {} }) };
  for (const value of [true, false, null]) {
    const result = vm.runInNewContext(commands + '\nwriteStyle()', { Api, Asc: { scope: { styleName: 'Test', styleChanges: { paragraphNative: { SuppressAutoHyphens: value } } } } });
    assert.equal(result.saved, true, result.error);
    assert.equal(stored.SuppressAutoHyphens, value === null ? undefined : value);
    assert.equal(stored.KeepNext, true);
  }
});

test('direct paragraph suppression history schedules native layout and dictionary recalculation', () => {
  const start = paragraph.indexOf('Paragraph.prototype.Refresh_RecalcData =');
  const end = paragraph.indexOf('Paragraph.prototype.Refresh_RecalcData2 =', start);
  const ids = Object.fromEntries([...paragraph.slice(start, end).matchAll(/AscDFH\.(historyitem_\w+)/g)].map(m => [m[1], m[1]]));
  ids.historyitem_Paragraph_SuppressAutoHyphens = 'historyitem_Paragraph_SuppressAutoHyphens';
  const fn = vm.runInNewContext('function Paragraph(){}\n' + paragraph.slice(start, end) + '\nParagraph.prototype.Refresh_RecalcData', { AscDFH: ids });
  let layout = 0, dictionaries = 0;
  fn.call({ Parent: {}, NeedHyphenateText: () => dictionaries++, Get_DocumentPrev: () => null, Refresh_RecalcData2: () => layout++ }, { Type: ids.historyitem_Paragraph_SuppressAutoHyphens });
  assert.equal(layout, 1);
  assert.equal(dictionaries, 1);
});

});
