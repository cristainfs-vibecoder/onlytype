import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/word/Editor/Styles/para-spacing.js');
describe('style-native-borders', { skip }, async () => {
const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
const styles = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Styles.js', import.meta.url), 'utf8');
const spacing = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Styles/para-spacing.js', import.meta.url), 'utf8');
const namespace = () => new Proxy(function () {}, { get: (target, key) => key in target ? target[key] : namespace() });
function fixture() {
  const c = { Asc: { LigaturesType: { None: 0 }, c_oAscShd: { Nil: 1, Clear: 0 } }, AscWord: {}, AscCommon: namespace(), AscFormat: namespace(), AscFonts: {}, g_dKoef_pt_to_mm: 25.4 / 72 };
  c.window = c; vm.createContext(c);
  vm.runInContext(styles.slice(styles.indexOf('function CDocumentColor('), styles.indexOf('function CParaTab(')), c);
  vm.runInContext(spacing, c);
  vm.runInContext(styles.slice(styles.indexOf('function CParaTab('), styles.indexOf('CParaPr.prototype.InitDefault =')), c);
  let stored = new c.CParaPr(), writes = 0;
  const base = new c.CParaPr(); base.Brd.Bottom = new c.CDocumentBorder(); base.Brd.Bottom.Value = 1; base.Brd.Bottom.Size = 10 * 25.4 / 72; base.Brd.Bottom.Space = 2 * 25.4 / 72;
  stored.Brd.Top = new c.CDocumentBorder(); stored.Brd.Top.Value = 2; stored.Brd.Top.Size = 3;
  stored.Spacing.BeforeLines = 123; stored.KeepNext = false;
  const effective = () => { const p = base.Copy(); p.Merge(stored); return p; };
  const style = { GetType: () => 'paragraph', ToJSON: () => '{"styleId":"test"}', Style: { Get_Id: () => 'test', Get_Type: () => 1 }, GetTextPr: () => ({}), GetParaPr: () => ({ ParaPr: stored.Copy() }), SetParaPr: p => { stored = p.ParaPr.Copy(); writes++; } };
  const api = { GetDocument: () => ({ GetStyle: () => style, Document: { GetStyles: () => ({ Get_Pr: () => ({ ParaPr: effective() }) }) } }), CreateParaPr: () => ({ ParaPr: new c.CParaPr(), SetBottomBorder() { this.ParaPr.Brd.Bottom = new c.CDocumentBorder(); this.ParaPr.Brd.Bottom.Value = 1; } }), CreateTextPr: () => ({ TextPr: {}, SetColor(value) { this.TextPr.Color = new c.CDocumentColor(...value); } }), Color: (...rgb) => rgb, ThemeColor() {} };
  const run = (changes, preflight = false) => vm.runInNewContext(source + (preflight ? '\nwriteStyle(Api,Asc.scope)' : '\nwriteStyle()'), { Api: api, Asc: { scope: { styleName: 'Test', styleChanges: changes } } });
  return { run, effective, get stored() { return stored; }, get writes() { return writes; } };
}
test('changing an inherited side color copies that whole side, retaining its imported size and independent sides', () => {
  const f = fixture(); const result = f.run({ borderChanges: { Bottom: { paint: { hex: '#123456' } } } });
  assert.equal(result.saved, true, result.error);
  assert.equal(f.stored.Brd.Bottom.Size, 10 * 25.4 / 72); assert.equal(f.stored.Brd.Bottom.Space, 2 * 25.4 / 72);
  assert.equal(f.stored.Brd.Bottom.Color.r, 18); assert.equal(f.stored.Brd.Top.Value, 2); assert.equal(f.stored.Brd.Top.Size, 3);
  assert.equal(f.stored.Spacing.BeforeLines, 123); assert.equal(f.stored.KeepNext, false); assert.equal(f.writes, 1);
});
test('explicit no border keeps its dimensions and remains different from inheriting the whole side', () => {
  const f = fixture(); assert.equal(f.run({ borderChanges: { Bottom: { type: 'none' } } }).saved, true);
  assert.equal(f.stored.Brd.Bottom.Value, -1); assert.equal(f.stored.Brd.Bottom.Size, 10 * 25.4 / 72);
  assert.equal(f.run({ borderChanges: { Bottom: null } }).saved, true);
  assert.equal(f.stored.Brd.Bottom, undefined); assert.equal(f.effective().Brd.Bottom.Value, 1);
  assert.equal(f.stored.Brd.Top.Value, 2);
});
test('measure edits use native millimeters and retain the currently imported stroke until explicitly changed', () => {
  const f = fixture(); assert.equal(f.run({ borderChanges: { Top: { size: 1.25, space: 4 } } }).saved, true);
  assert.equal(f.stored.Brd.Top.Value, 2); assert.equal(f.stored.Brd.Top.Size, 1.25 * 25.4 / 72); assert.equal(f.stored.Brd.Top.Space, 4 * 25.4 / 72);
  assert.equal(f.run({ borderChanges: { Top: { type: 'single' } } }).saved, true); assert.equal(f.stored.Brd.Top.Value, 1);
});
test('border deltas validate every side before a native write and keep the current integration limits explicit', () => {
  for (const borderChanges of [{ Bottom: { size: 6.25 } }, { Bottom: { space: -1 } }, { Bottom: { type: 'dashed' } }, { Diagonal: { type: 'single' } }, { Top: { size: 1 }, Bottom: { unknown: true } }]) {
    const f = fixture(); assert.ok(f.run({ borderChanges }).error); assert.equal(f.writes, 0);
  }
  const f = fixture(); assert.equal(f.run({ borderChanges: { Left: { type: 'single' } } }, true).validated, true); assert.equal(f.writes, 0);
});

});
