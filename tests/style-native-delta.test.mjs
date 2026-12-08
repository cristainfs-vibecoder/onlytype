import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/word/Editor/Styles/para-spacing.js');
describe('style-native-delta', { skip }, async () => {
const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
const styles = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Styles.js', import.meta.url), 'utf8');
const spacing = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Styles/para-spacing.js', import.meta.url), 'utf8');
const namespace = () => new Proxy(function () {}, { get(target, key) { return key in target ? target[key] : namespace(); } });
function model() {
  const c = { Asc: { LigaturesType: { None: 0 }, c_oAscTabType: { Clear: 2, Left: 8, Center: 1, Right: 7 }, c_oAscTabLeader: { None: 4, Dot: 0, Hyphen: 2 } }, AscCommon: namespace(), AscWord: {}, AscFormat: namespace(), AscFonts: {}, tab_Clear: 2 };
  c.window = c;
  vm.createContext(c);
  vm.runInContext(styles.slice(styles.indexOf('function CRFonts()'), styles.indexOf('function CParaTab(')), c);
  vm.runInContext(spacing, c);
  vm.runInContext(styles.slice(styles.indexOf('function CParaTab('), styles.indexOf('CParaPr.prototype.InitDefault =')), c);
  return c;
}

test('paragraph delta keeps false, zero and body level explicit without losing unedited spacing leaves', () => {
  const { CParaPr } = model();
  let stored = new CParaPr(), writes = 0;
  stored.Bidi = true;
  stored.Spacing.Before = 12.7;
  stored.Spacing.BeforeLines = 200;
  stored.Spacing.BeforeAutoSpacing = true;
  stored.Spacing.AfterLines = 150;
  stored.Spacing.AfterPct = 250;
  const style = { GetType: () => 'paragraph', ToJSON: () => '{"styleId":"test"}', GetTextPr: () => ({}), GetParaPr: () => ({ ParaPr: stored.Copy(), Parent: style }), SetParaPr: value => { stored = value.ParaPr.Copy(); writes++; } };
  const run = changes => vm.runInNewContext(source + '\nwriteStyle()', { Api: { GetDocument: () => ({ GetStyle: () => style }) }, Asc: { scope: { styleName: 'Test', styleChanges: changes } } });
  const result = run({ paragraphNative: { 'Spacing.Before': 0, 'Spacing.BeforeLines': 0, 'Spacing.BeforeAutoSpacing': false, OutlineLvl: 9, SuppressLineNumbers: false } });
  assert.equal(result.saved, true, result.error);
  assert.equal(writes, 1);
  assert.equal(stored.Spacing.Before, 0);
  assert.equal(stored.Spacing.BeforeLines, 0);
  assert.equal(stored.Spacing.BeforeAutoSpacing, false);
  assert.equal(stored.Spacing.AfterLines, 150);
  assert.equal(stored.Spacing.AfterPct, 250);
  assert.equal(stored.Bidi, true);
  assert.equal(stored.OutlineLvl, 9);
  assert.equal(stored.SuppressLineNumbers, false);
  assert.equal(run({ paragraphNative: { 'Spacing.Before': null, 'Spacing.BeforeLines': null, 'Spacing.BeforeAutoSpacing': null } }).saved, true);
  assert.equal(stored.Spacing.Before, undefined);
  assert.equal(stored.Spacing.BeforeLines, undefined);
  assert.equal(stored.Spacing.BeforeAutoSpacing, undefined);
  assert.equal(stored.Spacing.AfterLines, 150);
  assert.equal(run({ paragraphNative: { NoIndentAfter: true } }).error != null, true);
  assert.equal(writes, 2, 'style-only rule is never accepted as a paragraph leaf');
});
function fixture(linked = false) {
  const { CTextPr } = model();
  let stored = new CTextPr(), writes = 0;
  stored.RFonts.SetAll('Original');
  stored.RFonts.AsciiTheme = 'majorAscii';
  stored.Lang.Bidi = 1025;
  stored.FontFeatures = 'ss02=1';
  stored.FontSizeCS = 17;
  stored.BoldCS = true;
  const style = { GetType: () => 'paragraph', ToJSON: () => JSON.stringify({ styleId: 'test', ...(linked ? { link: 'pair' } : {}) }), GetTextPr: () => ({ TextPr: stored.Copy(), Parent: style }), GetParaPr: () => ({}), SetTextPr: value => { stored = value.TextPr.Copy(); writes++; } };
  const run = (changes, preflight = false) => vm.runInNewContext(source + (preflight ? '\nwriteStyle(Api,Asc.scope)' : '\nwriteStyle()'), { Api: { GetDocument: () => ({ GetStyle: () => style }) }, Asc: { scope: { styleName: 'Test', styleChanges: changes, stylePreview: preflight === 'preview' } } });
  return { run, get stored() { return stored; }, get writes() { return writes; } };
}

test('script delta changes only the requested native font slot, retaining other themes, language and OpenType', () => {
  const f = fixture();
  assert.equal(f.run({ textNative: { 'RFonts.CS': { theme: 'minorBidi' }, BoldCS: false, FontSizeCS: 14, RTL: false } }, true).validated, true);
  assert.equal(f.writes, 0);
  const result = f.run({ textNative: { 'RFonts.CS': { theme: 'minorBidi' }, BoldCS: false, FontSizeCS: 14, RTL: false } });
  assert.equal(result.saved, true, result.error);
  assert.equal(f.writes, 1);
  assert.equal(f.stored.RFonts.CS, undefined);
  assert.equal(f.stored.RFonts.CSTheme, 'minorBidi');
  assert.equal(f.stored.RFonts.AsciiTheme, 'majorAscii');
  assert.equal(f.stored.RFonts.HAnsi.Name, 'Original');
  assert.equal(f.stored.BoldCS, false);
  assert.equal(f.stored.RTL, false);
  assert.equal(f.stored.FontSizeCS, 14);
  assert.equal(f.stored.Lang.Bidi, 1025);
  assert.equal(f.stored.FontFeatures, 'ss02=1');
});

test('native preview identifies text commits, including resets, without writing the document', () => {
  const f = fixture(true);
  const reset = f.run({ textNative: { BoldCS: null } }, 'preview');
  assert.equal(reset.prepared, true, reset.error);
  assert.equal(reset.writesText, true);
  assert.equal(reset.text.BoldCS, undefined);
  assert.equal(f.run({}, 'preview').writesText, false);
  assert.equal(f.stored.BoldCS, true);
  assert.equal(f.writes, 0);
});

test('script reset removes only the selected slot pair and leaf, preserving explicit defaults elsewhere', () => {
  const f = fixture();
  assert.equal(f.run({ textNative: { 'RFonts.Ascii': null, BoldCS: null, 'RFonts.Hint': 0 } }).saved, true);
  assert.equal(f.stored.RFonts.Ascii, undefined);
  assert.equal(f.stored.RFonts.AsciiTheme, undefined);
  assert.equal(f.stored.RFonts.HAnsi.Name, 'Original');
  assert.equal(f.stored.BoldCS, undefined);
  assert.equal(f.stored.FontSizeCS, 17);
  assert.equal(f.stored.RFonts.Hint, 0);
});

test('all sixteen native ligature masks and an inherited reset preserve unrelated text properties', () => {
  const f = fixture();
  for (let mask = 0; mask < 16; mask++) {
    const result = f.run({ textNative: { Ligatures: mask } });
    assert.equal(result.saved, true, result.error);
    assert.equal(f.stored.Ligatures, mask);
    assert.equal(f.stored.FontFeatures, 'ss02=1');
    assert.equal(f.stored.RFonts.AsciiTheme, 'majorAscii');
    assert.equal(f.stored.FontSizeCS, 17);
  }
  assert.equal(f.run({ textNative: { Ligatures: null } }).saved, true);
  assert.equal(f.stored.Ligatures, undefined);
  assert.equal(f.stored.FontFeatures, 'ss02=1');
  for (const mask of [-1, 16, 1.5, '0']) assert.match(f.run({ textNative: { Ligatures: mask } }).error, /inválida/);
  assert.equal(f.writes, 17);
});

test('native property reader retains explicit zero ligatures and distinguishes an absent mask', () => {
  const { CTextPr } = model();
  const native = new CTextPr();
  const read = value => vm.runInNewContext(source + '\nnativePropertyReader(api).text(native)', { api: { GetDocument: () => ({}) }, native: value });
  assert.equal('Ligatures' in read(native), false);
  native.Ligatures = 0;
  assert.equal(read(native).Ligatures, 0);
  native.Ligatures = 15;
  assert.equal(read(native).Ligatures, 15);
});

test('native delta validates every leaf before commit and permits linked styles', () => {
  for (const changes of [
    { textNative: { BoldCS: false, Unknown: true } },
    { textNative: { 'RFonts.CS': { theme: 'invented' } } },
    { textNative: { BoldCS: 'false' } },
    { textNative: { 'RFonts.Hint': -1 } },
    { textNative: { FontSizeCS: 0 } },
    { textNative: { 'RFonts.CS': { name: 'A', theme: 'minorBidi' } } },
  ]) {
    const f = fixture();
    assert.ok(f.run(changes).error);
    assert.equal(f.writes, 0);
  }
  const linked = fixture(true);
  assert.equal(linked.run({ textNative: { BoldCS: false, 'Lang.Val': 1046 } }, true).validated, true);
  assert.equal(linked.writes, 0, 'preflight must remain read-only');
  assert.equal(linked.run({ textNative: { BoldCS: false, 'Lang.Val': 1046 } }).saved, true);
  assert.equal(linked.writes, 1);
  assert.equal(linked.stored.BoldCS, false);
  assert.equal(linked.stored.Lang.Val, 1046);
  assert.equal(linked.stored.Lang.Bidi, 1025);
  assert.equal(linked.stored.FontFeatures, 'ss02=1');
});

test('native text snapshot reports effective script values and leaf origins without flattening the theme', () => {
  const { CTextPr } = model();
  const defaults = new CTextPr(), base = new CTextPr(), own = new CTextPr();
  defaults.RFonts.SetAll('Default');
  defaults.FontSizeCS = 11;
  base.RFonts.CSTheme = 'minorBidi';
  base.BoldCS = true;
  own.BoldCS = false;
  own.RFonts.Hint = 0;
  own.Lang.EastAsia = 1041;
  const wrap = native => new Proxy({ TextPr: native, ToJSON: () => '{}' }, { get: (target, key) => key in target ? target[key] : () => undefined });
  const make = (name, id, native, parent) => ({ GetName: () => name, GetType: () => 'paragraph', ToJSON: () => JSON.stringify({ styleId: id, basedOn: parent }), GetTextPr: () => wrap(native.Copy()), GetParaPr: () => wrap({}) });
  const styles = [make('Base', 'base', base), make('Child', 'child', own, 'base')];
  const doc = { GetAllStyles: () => styles, GetStyle: name => styles.find(s => s.GetName() === name), GetDefaultTextPr: () => wrap(defaults.Copy()), GetDefaultParaPr: () => wrap({}) };
  const result = JSON.parse(vm.runInNewContext(source + '\nreadStyle(api,scope)', { api: { GetDocument: () => doc }, scope: { styleName: 'Child' } }));
  assert.equal(result.nativeText.values.BoldCS, false);
  assert.equal(result.nativeText.sources.BoldCS.kind, 'self');
  assert.equal(result.nativeText.values['RFonts.CS'].theme, 'minorBidi');
  assert.equal(result.nativeText.sources['RFonts.CS'].name, 'Base');
  assert.equal(result.nativeText.values['RFonts.Hint'], 0);
  assert.equal(result.nativeText.values.FontSizeCS, 11);
  assert.equal(result.nativeText.own['RFonts.CS'], undefined);
  assert.equal(base.RFonts.CSTheme, 'minorBidi');
});

test('native paragraph snapshot distinguishes inherited direction, own false, zero and explicit body level', () => {
  const { CTextPr, CParaPr, CParaTabs, CParaTab, Asc } = model();
  const defaults = new CParaPr(), base = new CParaPr(), own = new CParaPr();
  defaults.Spacing.After = 2.54;
  base.Bidi = true; base.KeepNext = true; base.Ind.Left = 12.7;
  own.KeepNext = false; own.Ind.Left = 0; own.OutlineLvl = 9;
  base.Tabs = new CParaTabs(); base.Tabs.Add(new CParaTab(8, 25.4, 0));
  own.Tabs = new CParaTabs(); own.Tabs.Add(new CParaTab(2, 25.4, 4)); own.Tabs.Add(new CParaTab(8, 50.8, 2));
  const wrap = (native, key) => new Proxy({ [key]: native, ToJSON: () => '{}' }, { get: (target, field) => field in target ? target[field] : () => undefined });
  const make = (name, id, paragraph, parent) => ({ GetName: () => name, GetType: () => 'paragraph', ToJSON: () => JSON.stringify({ styleId: id, basedOn: parent }), GetTextPr: () => wrap(new CTextPr(), 'TextPr'), GetParaPr: () => wrap(paragraph.Copy(), 'ParaPr') });
  const entries = [make('Base', 'base', base), make('Child', 'child', own, 'base')];
  const doc = { GetAllStyles: () => entries, GetStyle: name => entries.find(s => s.GetName() === name), GetDefaultTextPr: () => wrap(new CTextPr(), 'TextPr'), GetDefaultParaPr: () => wrap(defaults.Copy(), 'ParaPr') };
  const result = JSON.parse(vm.runInNewContext(source + '\nreadStyle(api,scope)', { api: { GetDocument: () => doc }, Asc, scope: { styleName: 'Child' } }));
  assert.equal(result.nativeParagraph.values.Bidi, true);
  assert.equal(result.nativeParagraph.sources.Bidi.name, 'Base');
  assert.equal(result.nativeParagraph.values.KeepNext, false);
  assert.equal(result.nativeParagraph.sources.KeepNext.kind, 'self');
  assert.equal(result.nativeParagraph.values['Ind.Left'], 0);
  assert.equal(result.nativeParagraph.inherited['Ind.Left'], 12.7);
  assert.equal(result.nativeParagraph.values.OutlineLvl, 9);
  assert.equal(result.nativeParagraph.values['Spacing.After'], 2.54);
  assert.equal(result.nativeTabs.values.length, 1);
  assert.equal(result.nativeTabs.values[0].position, 50.8);
  assert.equal(result.nativeTabs.values[0].leader, 2);
  assert.equal(result.nativeTabs.values[0].source.kind, 'self');
  assert.equal(result.nativeTabs.inherited[0].position, 25.4);
  assert.equal(result.nativeTabs.inherited[0].source.name, 'Base');
  assert.equal(result.nativeTabs.own[0].alignment, 2, 'own Clear remains distinct from absence');
});

});
