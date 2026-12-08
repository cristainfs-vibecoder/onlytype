import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { inheritMarkerFormatting, markerPatch } from '../extensions/style-editor/ui/src/numbering-draft-state.js';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/word/Editor/Styles/para-spacing.js');
describe('numbering-level-delta', { skip }, async () => {
const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
const styles = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Styles.js', import.meta.url), 'utf8');
const spacing = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Styles/para-spacing.js', import.meta.url), 'utf8');
const namespace = () => new Proxy(function () {}, { get: (target, key) => key in target ? target[key] : namespace() });
function fixture(full = false) {
  const c = { Asc: { LigaturesType: { None: 0 }, c_oAscShd: { Clear: 0, Nil: 1 }, c_oAscTabType: { Clear: 2 }, c_oAscTabLeader: { None: 4 } }, AscWord: {}, AscCommon: namespace(), AscFormat: namespace(), AscFonts: {}, g_dKoef_pt_to_mm: 25.4 / 72, tab_Clear: 2 };
  c.window = c; vm.createContext(c);
  vm.runInContext(styles.slice(styles.indexOf('function CDocumentColor('), styles.indexOf('function CParaTab(')), c);
  vm.runInContext(spacing, c);
  vm.runInContext(styles.slice(styles.indexOf('function CParaTab('), styles.indexOf('CParaPr.prototype.InitDefault =')), c);
  class Level {
    constructor() { this.TextPr = new c.CTextPr(); this.ParaPr = new c.CParaPr(); this.Format = 'decimal'; this.Start = 1; this.Restart = -1; this.Suff = 0; this.Legacy = { untouched: true }; }
    Copy() { const copy = Object.assign(new Level(), this); copy.TextPr = this.TextPr.Copy(); copy.ParaPr = this.ParaPr.Copy(); return copy; }
    GetPStyle() { return this.PStyle; } SetPStyle(id) { this.PStyle = id; }
    ToJson() { return { numFmt: { val: this.Format }, lvlText: '%1.', start: this.Start }; } // Deliberately incomplete preset codec.
    static FromJson(data) { const level = new Level(); level.Format = ['decimal', 'ordinal'].includes(data.numFmt.val) ? data.numFmt.val : 'decimal'; return level; }
  }
  const levels = Array.from({ length: 9 }, () => new Level()), writes = [];
  for (const level of levels) { level.TextPr.RFonts.SetAll('Original'); level.TextPr.FontSizeCS = 17; level.ParaPr.Bidi = true; level.ParaPr.Spacing.BeforeLines = 123; level.ParaPr.Spacing.AfterPct = 250; }
  levels[0].PStyle = 'test'; const original = levels.slice(); let start = 7, rootWrites = 0;
  const overrides = { 2: { GetLvl: () => full ? levels[2] : undefined, GetStartOverride: () => start } };
  const Num = { LvlOverride: overrides, GetId: () => 'list', GetLvl: i => levels[i], GetStartOverride: i => i === 2 ? start : -1, SetLvl: (copy, i) => { levels[i] = copy; writes.push(['shared', i]); }, SetLvlOverride: (copy, i, next) => { if (copy) levels[i] = copy; start = next; writes.push([copy ? 'override' : 'start-only', i]); } };
  const numbering = { Num, ToJSON: () => JSON.stringify({ num: { list: { abstractNumId: 'abstract' } }, abstractNum: { abstract: { lvl: levels.map(level => level.ToJson()) } } }) };
  const wrapText = native => ({ TextPr: native, SetFontFeatures(value) { this.TextPr.FontFeatures = value === null ? undefined : value; } });
  const wrapPara = native => ({ ParaPr: native, GetNumPr: () => ({ GetNumbering: () => numbering, GetLevelIndex: () => 0 }), SetNumPr: () => true });
  const style = { GetType: () => 'paragraph', GetName: () => 'Test', ToJSON: () => '{"styleId":"test"}', GetTextPr: () => wrapText(new c.CTextPr()), GetParaPr: () => wrapPara(new c.CParaPr()), SetParaPr: () => { rootWrites++; }, Style: { Get_Id: () => 'test' } };
  const document = { GetStyle: () => style, GetAllStyles: () => [style], GetAllParagraphs: () => [], GetDefaultTextPr: () => wrapText(new c.CTextPr()), GetDefaultParaPr: () => wrapPara(new c.CParaPr()), Document: { GetNumbering: () => ({ GetNum: id => id === 'list' ? Num : null }) } };
  const scope = { styleName: 'Test', styleChanges: { numbering: { id: 'list', level: 0, attachToStyle: false, baseline: numbering.ToJSON(), levels: [], levelChanges: [{ index: 2, properties: { textNative: { BoldCS: false, FontSizeCS: 14, 'RFonts.CS': { theme: 'minorBidi' } }, paragraphNative: { Bidi: false, 'Spacing.BeforeLines': 0 }, fontFeatures: 'ss02=0' } }] } } };
  const api = { GetDocument: () => document, CreateTextPr: () => wrapText(new c.CTextPr()), CreateParaPr: () => wrapPara(new c.CParaPr()) };
  return { scope, levels, original, writes, style, api, c, Num, Level, get start() { return start; }, get rootWrites() { return rootWrites; }, run: preflight => vm.runInNewContext(source + (preflight ? '\nwriteStyle(Api,Asc.scope)' : '\nwriteStyle()'), { Api: api, Asc: { scope }, AscBuilder: { ApiNumbering: function () { return numbering; } }, AscWord: { CNumberingLvl: Level }, AscCommonWord: { CParaTab: c.CParaTab, CParaTabs: c.CParaTabs } }) };
}
test('following text removes nonzero marker spacing and position through native writes without touching other levels or imported leaves', () => {
  const f = fixture();
  f.levels[2].TextPr.Spacing = 2 * 25.4 / 72;
  f.levels[2].TextPr.Position = -3 * 25.4 / 72;
  f.levels[2].TextPr.DStrikeout = true;
  f.levels[2].TextPr.FontFeatures = 'ss02=1;cv01=3';
  const { textNative, fontFeatures } = inheritMarkerFormatting('ss02=1;cv01=3');
  f.scope.styleChanges.numbering.levelChanges = [{ index: 2, properties: { textNative, fontFeatures } }];
  const result = f.run();
  assert.equal(result.saved, true, result.error);
  assert.equal(f.levels[2].TextPr.Spacing, undefined);
  assert.equal(f.levels[2].TextPr.Position, undefined);
  assert.equal(f.levels[2].TextPr.DStrikeout, true);
  assert.equal(f.levels[2].TextPr.FontFeatures, 'cv01=3');
  assert.equal(f.levels[2].TextPr.FontSizeCS, 17);
  assert.equal(f.levels[3], f.original[3]);
  assert.equal(f.rootWrites, 0);
});

test('marker measures round-trip typed native leaves within their limits and reject values beyond them before writing', () => {
  for (const [tracking, position] of [[-400,-200],[2000,200],[0,0]]) {
    const f = fixture();
    f.scope.styleChanges.numbering.levelChanges = [{index:2,properties:markerPatch({tracking,position})}];
    assert.equal(f.run().saved,true);
    assert.ok(Math.abs(f.levels[2].TextPr.Spacing-tracking/20*25.4/72)<1e-9);
    assert.ok(Math.abs(f.levels[2].TextPr.Position-position/2*25.4/72)<1e-9);
    assert.equal(f.rootWrites,0);
  }
  for (const values of [{tracking:-401},{tracking:2001},{position:-201},{position:201}]) {
    const f=fixture(); f.scope.styleChanges.numbering.levelChanges=[{index:2,properties:markerPatch(values)}];
    assert.match(f.run().error,/inválid/); assert.deepEqual(f.writes,[]);
  }
});

test('typed level edits preserve properties omitted by JSON, other levels and a start-only override', () => {
  const f = fixture(); assert.equal(f.run(true).validated, true); assert.deepEqual(f.writes, []);
  const result = f.run(); assert.equal(result.saved, true, result.error);
  assert.equal(f.levels[2].TextPr.BoldCS, false); assert.equal(f.levels[2].TextPr.FontSizeCS, 14); assert.equal(f.levels[2].TextPr.RFonts.CSTheme, 'minorBidi');
  assert.equal(f.levels[2].TextPr.RFonts.Ascii.Name, 'Original'); assert.equal(f.levels[2].TextPr.FontFeatures, 'ss02=0');
  assert.equal(f.levels[2].ParaPr.Bidi, false); assert.equal(f.levels[2].ParaPr.Spacing.BeforeLines, 0); assert.equal(f.levels[2].ParaPr.Spacing.AfterPct, 250);
  assert.equal(f.levels[2].Legacy, f.original[2].Legacy); assert.equal(f.levels[3], f.original[3]); assert.equal(f.start, 7); assert.equal(f.rootWrites, 0); assert.deepEqual(f.writes, [['shared', 2]]);
});
test('an edited full level override retains its start and reset -1 only removes that start', () => {
  const f = fixture(true); f.scope.styleChanges.numbering.levelChanges[0].startOverride = -1;
  assert.equal(f.run().saved, true); assert.equal(f.start, -1); assert.deepEqual(f.writes, [['override', 2]]); assert.equal(f.levels[2].ParaPr.Spacing.AfterPct, 250);
});
test('all level deltas are validated before any native level or style is committed', () => {
  for (const entry of [{ index: 8, properties: { noIndentAfter: true } }, { index: 9, properties: { textNative: { Bold: true } } }, { index: 8, properties: { paragraphNative: { 'Spacing.BeforeLines': -1 } } }, { index: 8, startOverride: -2 }, { index: 2, start: 3 }]) {
    const f = fixture(); f.scope.styleChanges.numbering.levelChanges.push(entry); assert.match(f.run().error, /inválid|desconhecid|contextual|nível/, JSON.stringify(entry)); assert.deepEqual(f.writes, []); assert.equal(f.rootWrites, 0);
  }
});
test('shared start, restart, separator and legal numbering update only the explicitly selected level fields', () => {
  const f = fixture(); f.scope.styleChanges.numbering.levelChanges = [{ index: 2, start: 0, restart: 1, separator: 'space', legal: true, startOverride: -1 }];
  const result = f.run(); assert.equal(result.saved, true, result.error);
  assert.equal(f.levels[2].Start, 0); assert.equal(f.levels[2].Restart, 1); assert.equal(f.levels[2].Suff, 1); assert.equal(f.levels[2].IsLgl, true); assert.equal(f.start, -1);
  assert.equal(f.levels[2].TextPr.FontSizeCS, 17); assert.equal(f.levels[2].ParaPr.Bidi, true); assert.deepEqual(f.writes, [['shared', 2], ['start-only', 2]]);
});

test('a numbering stop moves as native Num without replacing other imported stops or levels', () => {
  const f = fixture(), tabs = new f.c.CParaTabs();
  tabs.Add(new f.c.CParaTab(5, 12.7, 4));
  tabs.Add(new f.c.CParaTab(3, 38.1, 1));
  f.levels[2].ParaPr.Tabs = tabs;
  f.scope.styleChanges.numbering.levelChanges = [{ index: 2, properties: { tabChanges: [
    { action: 'clear', position: 12.7 },
    { action: 'set', from: 12.7, position: 25.4, alignment: 'Num', leader: 'None' },
  ] } }];
  assert.equal(f.run(true).validated, true);
  assert.deepEqual(f.writes, []);
  const result = f.run();
  assert.equal(result.saved, true, result.error);
  const updated = f.levels[2].ParaPr.Tabs.Tabs;
  assert.equal(updated.find(tab => tab.Pos === 25.4).Value, 5);
  assert.equal(updated.find(tab => tab.Pos === 38.1).Value, 3);
  assert.equal(updated.find(tab => tab.Pos === 38.1).Leader, 1);
  assert.equal(tabs.Tabs[0].Pos, 12.7);
  assert.equal(f.levels[3], f.original[3]);
  assert.equal(f.start, 7);
  assert.equal(f.rootWrites, 0);
});

test('changing only marker density inherits both colours from its paragraph style context', () => {
  const f = fixture(), inherited = new f.c.CTextPr(); inherited.Shd = new f.c.CDocumentShd();
  inherited.Shd.Value = 0; inherited.Shd.Fill = new f.c.CDocumentColor(12, 34, 56); inherited.Shd.Color = new f.c.CDocumentColor(78, 90, 123);
  f.style.GetEffectiveTextPr = () => ({ TextPr: inherited });
  f.api.Color = f.api.ThemeColor = () => { throw Error('A density-only edit must retain inherited native colours.'); };
  f.scope.styleChanges.numbering.levelChanges = [{ index: 2, properties: { textShading: { density: 37 } } }];
  const result = f.run(); assert.equal(result.saved, true, result.error);
  assert.equal(f.levels[2].TextPr.Shd.Value, 13); assert.equal(f.levels[2].TextPr.Shd.Fill.r, 12); assert.equal(f.levels[2].TextPr.Shd.Color.g, 90);
  assert.equal(inherited.Shd.Value, 0); assert.equal(f.rootWrites, 0);
});

test('one-level read reports effective native properties, own origins and the independent start-only override without writes', () => {
  const f = fixture(), inherited = new f.c.CTextPr(); inherited.FontSize = 14; inherited.Italic = true;
  f.style.GetEffectiveTextPr = () => ({ TextPr: inherited });
  f.api.GetDocument().Document = { GetNumbering: () => ({ GetNum: () => f.Num }) };
  const result = vm.runInNewContext(source + '\nreadNumberingLevel(Api,{id:"list",index:2,styleName:"Test"})', { Api: f.api, Asc: { c_oAscTabType: { Left: 8, Clear: 2 }, c_oAscTabLeader: { None: 4 }, c_oAscNumberingFormat: { Decimal: 'decimal' } }, AscWord: { CNumberingLvl: f.Level } });
  const read = typeof result === 'string' ? JSON.parse(result) : result;
  assert.equal(read.error, undefined, read.error); assert.equal(read.nativeText.values.FontSize, 14); assert.equal(read.nativeText.values.Italic, true); assert.equal(read.nativeText.own.FontSize, undefined);
  assert.deepEqual(read.nativeText.sources.FontSizeCS, { kind: 'self', owner: 'level' }); assert.equal(read.startOverride, 7); assert.equal(read.fullOverride, false);
  assert.equal(read.nativeParagraph.values.Bidi, true); assert.equal(read.nativeParagraph.values['Spacing.BeforeLines'], 123); assert.deepEqual(f.writes, []); assert.equal(f.rootWrites, 0);
});

test('preview preparation reuses the typed native deltas and returns detached properties without committing', () => {
  const f = fixture(); f.scope.stylePreview = true;
  let textWrites = 0; f.style.SetTextPr = () => { textWrites++; };
  f.scope.styleChanges.textNative = { Bold: false, FontSizeCS: 19 };
  f.scope.styleChanges.paragraphNative = { KeepNext: false, 'Spacing.BeforeAutoSpacing': true };
  const result = f.run(true);
  assert.equal(result.prepared, true, result.error || 'A prévia deve retornar cópias nativas.'); assert.equal(result.text.Bold, false); assert.equal(result.text.FontSizeCS, 19);
  assert.equal(result.paragraph.KeepNext, false); assert.equal(result.paragraph.Spacing.BeforeAutoSpacing, true);
  assert.equal(result.numbering.preparedLevels[0].copy.TextPr.FontSizeCS, 14); assert.equal(result.numbering.preparedLevels[0].copy.ParaPr.Bidi, false);
  assert.equal(f.levels[2].TextPr.FontSizeCS, 17); assert.equal(f.levels[2].ParaPr.Bidi, true); assert.deepEqual(f.writes, []); assert.equal(f.rootWrites, 0);
  assert.equal(textWrites, 0);
  assert.equal(f.run().saved, true, 'the read-only mode is available only with the explicit API receiver');
  assert.equal(textWrites, 1); assert.equal(f.rootWrites, 1);
});

test('numbering font preparation is read-only and apply registers repeated level families once',()=>{
 const f=fixture(),registered=[],create=f.api.CreateTextPr;
 f.api.CreateTextPr=()=>({...create(),SetFontFamily:name=>registered.push(name)});
 const entry=index=>({index,properties:markerPatch({fontFamily:'New Family'})});
 f.scope.styleChanges.numbering.levelChanges=[entry(2),entry(3)];
 assert.equal(f.run(true).validated,true);assert.deepEqual(registered,[]);assert.deepEqual(f.writes,[]);
 f.scope.stylePreview=true;assert.equal(f.run(true).prepared,true);delete f.scope.stylePreview;
 assert.deepEqual(registered,[]);assert.deepEqual(f.writes,[]);
 f.scope.styleChanges.numbering.levelChanges.push({index:8,properties:{paragraphNative:{'Spacing.BeforeLines':-1}}});
 assert.ok(f.run(true).error);assert.deepEqual(registered,[]);f.scope.styleChanges.numbering.levelChanges.pop();
 const set=f.Num.SetLvl;f.Num.SetLvl=(...args)=>{assert.deepEqual(registered,['New Family'],'font registration precedes native level commit');return set(...args);};
 const result=f.run();assert.equal(result.saved,true,result.error);assert.deepEqual(registered,['New Family']);
 for(const index of [2,3]) {
  for(const slot of ['Ascii','HAnsi'])assert.equal(f.levels[index].TextPr.RFonts[slot].Name,'New Family');
  assert.equal(f.levels[index].TextPr.RFonts.CS.Name,'Original');assert.equal(f.levels[index].TextPr.FontSizeCS,17);
 }
});

});
