import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/word/Editor/Serialize2.js',
  'validation/sources/sdkjs/word/fromToJSON.js',
  'validation/sources/sdkjs/word/Editor/Run.js',
  'validation/sources/sdkjs/word/Editor/Paragraph_Recalculate.js',
  'validation/sources/sdkjs/word/Editor/Styles/para-spacing.js');
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { balanceLinesDefaults, balanceLinesProfile, decodeBalanceLines, encodeBalanceLines } from '../extensions/style-editor/ui/src/balance-lines-profile.js';
import { nativeParagraphProperties } from './fixtures/style-composition-native.mjs';
import { sdkPatches } from '../extensions/font-features/sdk-patches.mjs';

const source = fs.readFileSync('extensions/paragraph-composer/engine.js', 'utf8');
const context = { AscWord: {}, AscCommon: { align_Left: 1, align_Center: 2, align_Right: 0, align_Justify: 3 } };
context.window = context;
vm.runInNewContext(source, context);
const api = context.AscWord.ParagraphComposer, codec = context.AscWord.BalanceLines;
const on = { ...balanceLinesDefaults, enabled: true, avoidShort: false };
const plain = value => JSON.parse(JSON.stringify(value));
function input(widths, width, firstWidth = width) {
  const prefix = [0];
  for (const w of widths) prefix.push(prefix.at(-1) + w + 1);
  return { points: prefix.map((_, offset) => ({ offset })), width, firstWidth,
    measure: (a, b) => ({ width: prefix[b] - prefix[a] - 1, spaceWidth: b - a - 1 }) };
}

test('balance profile validates every decimal field, with identical UI and engine codecs', () => {
  assert.deepEqual(balanceLinesProfile(undefined), balanceLinesDefaults);
  let valid = 0;
  for (let value = 99000; value <= 121000; value++) {
    assert.deepEqual(plain(codec.decode(value)), decodeBalanceLines(value));
    const profile = codec.decode(value);
    if (profile) { valid++; assert.equal(codec.encode(profile), value); assert.equal(encodeBalanceLines(profile), value); }
  }
  assert.equal(valid, 108);
  for (const bad of [undefined, null, NaN, Infinity, 110106.5, '110106', 100000, 110111, 119106, 120106, 110206, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(codec.decode(bad), null); assert.equal(decodeBalanceLines(bad), null);
  }
  for (const patch of [{ shape: 3 }, { shape: -1 }, { maxLines: 1 }, { maxLines: 10.5 }, { enabled: 1 }, { avoidShort: 1 }]) {
    assert.equal(codec.encode({ ...on, ...patch }), null); assert.equal(encodeBalanceLines({ ...on, ...patch }), null);
  }
});

test('fixed line count eliminates a lone last word and scores the last line', () => {
  const m = input([3, 3, 3, 3], 11), greedy = api.greedy(m), plan = api.solveBalance(m, on);
  assert.deepEqual(plain(greedy.lines.map(l => l.to)), [3, 4]);
  assert.deepEqual(plain(plan.lines.map(l => l.to)), [2, 4]);
  assert.equal(plan.lines.length, greedy.lines.length);
  assert.ok(Math.abs(plan.cost - 2 * (4 / 11) ** 2) < 1e-12);
});

test('shape biases choose opposite first lines and equal lines break ties toward the longer first line', () => {
  const m = input([3, 3, 3, 3, 3], 13);
  for (const [shape, first] of [[0, 3], [1, 2], [2, 3]]) {
    const plan = api.solveBalance(m, { ...on, shape });
    assert.equal(plan.lines[0].to, first);
    assert.equal(plan.lines.length, 2);
  }
});

test('first-shorter shape wins even when equal lines are almost even', () => {
  // Word lengths of "Dos danos morais decorrentes da demora injustificada na solução do problema".
  const m = input([3, 5, 6, 11, 2, 6, 13, 2, 6, 2, 8], 45);
  const widths = shape => plain(api.solveBalance(m, { ...on, shape }).lines.map(line => line.width));
  assert.deepEqual(widths(0), [38, 35]);
  assert.deepEqual(widths(1), [31, 42]);
  assert.deepEqual(widths(2), [38, 35]);
});

test('balance does not keep the scratch object returned by measure', () => {
  let seed = 91;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
  for (let trial = 0; trial < 50; trial++) {
    const m = input(Array.from({ length: 12 }, () => 1 + random() % 6), 14), fresh = api.solveBalance(m, on), scratch = {};
    const shared = { ...m, measure: (a, b) => Object.assign(scratch, m.measure(a, b)) };
    assert.deepEqual(plain(api.solveBalance(shared, on)), plain(fresh));
  }
});

test('short-word penalties win small raggedness differences without changing line count', () => {
  const m = input([3, 3, 3, 3, 3], 13); m.points[3].short = true;
  assert.equal(api.solveBalance(m, on).lines[0].to, 3);
  const plan = api.solveBalance(m, { ...on, avoidShort: true });
  assert.equal(plan.lines[0].to, 2); assert.equal(plan.lines.length, 2);
});

test('off, one line, excessive line count and infeasible widths produce no balance plan', () => {
  assert.equal(api.solveBalance(input([3, 3], 20), on), null);
  assert.equal(api.solveBalance(input([4, 4, 4], 5), { ...on, maxLines: 2 }), null);
  assert.equal(api.solveBalance(input([3, 3, 3, 3], 11), { ...on, enabled: false }), null);
  assert.equal(api.solveBalance(input([30], 10), on), null);
});

test('balance ignores hyphen opportunities and agrees with exhaustive fixed-count partitions', () => {
  const hyphens = input([3, 3], 4); hyphens.points[1].hyphen = true;
  assert.equal(api.solveBalance(hyphens, on), null);
  let seed = 417;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
  for (let trial = 0; trial < 100; trial++) {
    const widths = Array.from({ length: 7 }, () => 1 + random() % 6), m = input(widths, 12, 9);
    const n = api.greedy(m).lines.length, profile = { ...on, shape: trial % 3, avoidShort: true };
    m.points[3].short = true;
    let optimum = Infinity;
    for (let mask = 0; mask < 64; mask++) {
      const ends = Array.from({ length: 6 }, (_, i) => i + 1).filter(i => mask & (1 << (i - 1))).concat(7);
      if (ends.length !== n) continue;
      let cost = 0, a = 0;
      ends.forEach((b, i) => {
        const capacity = i ? 12 : 9, width = m.measure(a, b).width;
        const target = profile.shape === 1 && !i || profile.shape === 2 && i ? .82 : 1;
        const miss = target - width / capacity;
        cost += width > capacity ? Infinity : miss * miss;
        if (i < n - 1 && m.points[b].short) cost += .15;
        a = b;
      });
      optimum = Math.min(optimum, cost);
    }
    const plan = api.solveBalance(m, profile);
    assert.equal(plan.lines.length, n); assert.ok(Math.abs(plan.cost - optimum) < 1e-10);
  }
});

test('custom.xml style profile restores valid on/off values, preserves inheritance and rejects invalid values', () => {
  const properties = new Map(), styles = {};
  for (const [id, value] of [['Heading', encodeBalanceLines(on)], ['Off', encodeBalanceLines(balanceLinesDefaults)], ['Inherited', undefined], ['Invalid', 110206]])
    styles[id] = { ParaPr: { BalanceLines: value }, Get_Type: () => 1, Get_Id: () => id };
  let depth = 0;
  context.AscCommon.History = { TurnOff() { depth++; }, TurnOn() { depth--; } };
  context.AscCommon.c_oVariantTypes = { vtLpwstr: 31 };
  const manager = { Style: styles, Get: id => styles[id] };
  const doc = { GetStyles: () => manager, CustomProperties: {
    getAllProperties: () => Array.from(properties, ([name, value]) => ({ asc_getName: () => name, asc_getValue: () => value })),
    AddProperty(name, type, value) { properties.set(name, value); }
  } };
  api.prepare(doc); assert.equal(depth, 0);
  const saved = JSON.parse(properties.get('BalanceLines'));
  assert.deepEqual(saved.styles.map(s => s.id), ['Heading', 'Off']);
  for (const style of Object.values(styles)) style.ParaPr.BalanceLines = undefined;
  api.restore(doc, Object.fromEntries(Object.entries(styles).map(([id, style]) => [id, { style }])));
  assert.equal(styles.Heading.ParaPr.BalanceLines, encodeBalanceLines(on));
  assert.equal(styles.Off.ParaPr.BalanceLines, encodeBalanceLines(balanceLinesDefaults));
  assert.equal(styles.Inherited.ParaPr.BalanceLines, undefined);
  assert.equal(api.decode(JSON.stringify({ version: 2, styles: [{ id: 'Heading', value: 110206 }] }), true, 'BalanceLines').unsupported, true);
});

describe('native balance fixtures', { skip }, async () => {
// Copies only four source files into a temporary folder. The validation symlink is
// exclusively read; no build or patch operation targets the application.
const patchRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'balance-patch-'));
after(() => fs.rmSync(patchRoot, { recursive: true, force: true }));
const names = ['word/Editor/Styles.js', 'word/Editor/Serialize2.js', 'word/fromToJSON.js', 'word/Editor/Run.js'];
for (const name of names) {
  fs.mkdirSync(path.dirname(path.join(patchRoot, name)), { recursive: true });
  fs.copyFileSync(path.join('validation/sources/sdkjs', name), path.join(patchRoot, name));
}
const patch = path.resolve('extensions/paragraph-composer/balance-sdkjs.patch');
execFileSync('git', ['apply', '--check', patch], { cwd: patchRoot });
execFileSync('git', ['apply', patch], { cwd: patchRoot });
const patched = name => fs.readFileSync(path.join(patchRoot, name), 'utf8');
function method(text, marker, cx) {
  const start = text.indexOf(marker), indent = text.slice(text.lastIndexOf('\n', start) + 1, start);
  const end = text.indexOf('\n' + indent + '};', start) + indent.length + 3;
  assert.ok(start >= 0 && end > start);
  return vm.runInNewContext('(' + text.slice(start + marker.indexOf('function'), end - 1) + ')', cx);
}

test('new patch applies after width, uses Serialize2 type 57 and reverses cleanly', () => {
  assert.equal(sdkPatches.indexOf('paragraph-composer/balance-sdkjs.patch'), sdkPatches.indexOf('paragraph-composer/width-sdkjs.patch') + 1);
  assert.match(patched('word/Editor/Serialize2.js'), /BalanceLines: 57/);
  execFileSync('git', ['apply', '--reverse', '--check', patch], { cwd: patchRoot });
});

const styles = patched('word/Editor/Styles.js');
const writeHistory = method(styles, 'CParaPr.prototype.Write_ToBinary = function', context);
const readHistory = method(styles, 'CParaPr.prototype.Read_FromBinary = function', context);
function history(value) {
  const bytes = Buffer.alloc(128); let position = 0, length = 0;
  const memory = { GetCurPosition: () => position, Skip(n) { position += n; }, Seek(n) { position = n; },
    WriteLong(n) { bytes.writeInt32LE(n, position); position += 4; length = Math.max(length, position); },
    GetLong() { const value = bytes.readInt32LE(position); position += 4; return value; } };
  writeHistory.call({ Brd: {}, ...value }, memory); position = 0;
  const result = {}; readHistory.call(result, memory);
  assert.equal(position, length);
  return { result, bytes: bytes.subarray(0, length) };
}
for (let mask = 0; mask < 8; mask++) test('history round-trip combination ' + mask + ' of redistribution / width / balance', () => {
  const value = {};
  if (mask & 1) value.SpaceRedistribution = 21;
  if (mask & 2) value.ComposerWidthAdjustment = 9;
  if (mask & 4) value.BalanceLines = encodeBalanceLines(on);
  const { result, bytes } = history(value);
  for (const field of ['SpaceRedistribution', 'ComposerWidthAdjustment', 'BalanceLines']) assert.equal(result[field], value[field]);
  assert.equal(bytes.length, mask ? 8 : 4);
  if (mask & 4) assert.ok(bytes.readInt32LE(4) >= 512 && bytes.readInt32LE(4) < 2 ** 31);
});

test('legacy history bytes remain unchanged and invalid packed balance is ignored', () => {
  const old = method(fs.readFileSync('validation/sources/sdkjs/word/Editor/Styles.js', 'utf8'), 'CParaPr.prototype.Write_ToBinary = function', context);
  for (const redistribution of [undefined, 0, 21]) for (const width of [undefined, 2, 9]) {
    const value = { SpaceRedistribution: redistribution, ComposerWidthAdjustment: width }, writes = [];
    old.call({ Brd: {}, ...value }, { GetCurPosition: () => 0, Skip() {}, Seek() {}, WriteLong(n) { writes.push(n); } });
    const { bytes } = history(value);
    assert.equal(bytes.readInt32LE(0), writes.at(-1));
    if (bytes.length === 8) assert.equal(bytes.readInt32LE(4), writes[0]);
  }
  const result = {}, values = [1 << 31, 31 | ((110206 - 100000 + 1) << 9)];
  readHistory.call(result, { GetLong: () => values.shift() });
  assert.equal(result.BalanceLines, undefined); assert.equal(result.SpaceRedistribution, undefined);
});



function fixture(text, capacity = 11, overrides = {}) {
  const cx = { AscWord: {}, AscCommon: { ...context.AscCommon }, AscBidi: { FLAG: { RTL: 2 } }, console };
  cx.window = cx;
  const runSource = patched('word/Editor/Run.js');
  for (const name of new Set(runSource.match(/\bpara_[A-Za-z_]+\b/g))) cx[name] = Object.keys(cx).length + 100;
  cx.MEASUREMENT_MAX_MM_VALUE = 10000;
  vm.runInNewContext(source, cx);
  class Pos {
    constructor(data = []) { this.Data = data; }
    Add(i) { this.Data.push(i); } Get(i) { return this.Data[i]; }
    Copy() { return new Pos(this.Data.slice()); } Set(p) { this.Data = p.Data.slice(); }
    IsEqual(p) { return JSON.stringify(this.Data) === JSON.stringify(p.Data); }
  }
  class Run {
    constructor() { this.Content = []; this.StartLine = 0; this.StartRange = 0; this.RecalcInfo = {}; this.ends = []; }
    IsMathRun() { return false; } Get_CompiledPr() { return { RFonts: { Hint: 0 } }; }
    Recalculate_MeasureContent() {} protected_AddRange(line) { return line ? this.ends[line - 1] : 0; }
    protected_FillRange(line, range, a, b) { this.ends[line] = b; }
    protected_GetRangeEndPos(line) { return this.ends[line]; }
  }
  cx.ParaRun = Run; Object.assign(cx.AscWord, { ParaRun: Run, CParagraphContentPos: Pos });
  Run.prototype.Recalculate_Range = method(runSource, 'ParaRun.prototype.Recalculate_Range = function', cx);
  Run.prototype.private_RecalculateNumbering = method(runSource, 'ParaRun.prototype.private_RecalculateNumbering = function', cx);
  Run.prototype.private_RecalculateLastTab = (tab, x) => x;
  const run = new Run();
  run.Content = Array.from(text, c => ({ Type: c === '\n' ? cx.para_NewLine : c === ' ' ? cx.para_Space : cx.para_Text,
    GetWidth: () => c === '\n' ? 0 : 1, GetCodePoint: () => c.codePointAt(0), getBidiType: () => 0,
    ResetTemporaryGrapheme() {}, ResetTemporaryHyphenAfter() {}, ResetCondensedWidth() {}, IsSpaceAfter: () => false, IsSpaceBefore: () => false,
    CanBeAtEndOfLine: () => true, CanBeAtBeginOfLine: () => true, isHyphenAfter: () => false, IsLigatureContinue: () => false,
    IsLigature: () => false, IsText: () => c !== ' ' && c !== '\n', CanAddNumbering: () => true,
    IsLineBreak: () => c === '\n', IsPageBreak: () => false, IsColumnBreak: () => false }));
  run.Content.push({ Type: cx.para_End, CanAddNumbering: () => false });
  const doc = { DrawingObjects: { drawingObjects: [] } };
  const pr = { BalanceLines: encodeBalanceLines(on), OutlineLvl: 0, Jc: 1, Ind: { Left: 0, Right: 0, FirstLine: 0 }, ...overrides };
  const p = { Content: [run], Parent: doc, GetLogicDocument: () => doc, GetTopDocumentContent: () => doc, IsTableCellContent: () => false,
    Is_Inline: () => true, Get_SectionPr() {}, Get_SectPr: () => ({ GetColumnCount: () => 1, GetGutter: () => 0 }),
    Get_CompiledPr2: () => ({ ParaPr: pr }), ShapeTextInRange() {}, IsUseXLimit: () => true, IsSingleRangeOnLine: () => true };
  run.Paragraph = p;
  const api = cx.AscWord.ParagraphComposer;
  const wrap = { Paragraph: p, XStart: 0, XLimit: capacity, XEnd: capacity, X: 0, XRange: 0, Line: 0, Range: 0, RangesCount: 0,
    autoHyphenation: true, autoHyphenLimit: 0, hyphenationZone: 0, isAutoHyphenation: () => true, getAutoHyphenWidth: item => item?.isHyphenAfter() ? 1 : 0,
    LineBreakPos: new Pos(), CurPos: new Pos([0]), ComplexFields: { isHiddenComplexFieldPart: () => false, isHiddenFieldContent: () => false },
    CheckUpdateLBP(i) { this.Set_LineBreakPos(i, true); }, Set_LineBreakPos(i, first) { this.LineBreakPos = this.CurPos.Copy(); this.LineBreakPos.Add(i); this.LineBreakFirst = first; },
    IsBalanceSingleByteDoubleByteWidth: () => false, IsCondensedSpaces: () => false, IsFastRecalculate: () => false, IsNeedShapeFirstWord: () => false, canPlaceAutoHyphenAfter: item => item.isHyphenAfter(),
    checkHyphenationZone: () => true, isFitOnLine: (x, w) => x + w <= capacity, checkLastAutoHyphen() {}, onEndRecalculateLineRange() {}, ResetLastAutoHyphen() {},
    Recalculate_Numbering(item, owner, paraPr, x) { return x + (p.markerWidth || 0); }
  };
  function layout() {
    const lines = []; run.ends = []; api.invalidate(p);
    for (let line = 0; line < 30; line++) {
      Object.assign(wrap, { X: pr.Ind.FirstLine && line === 0 ? pr.Ind.FirstLine : 0, XRange: 0, XEnd: capacity, Line: line, MoveToLBP: false, NewRange: false, End: false,
        Word: false, StartWord: false, FirstItemOnLine: true, EmptyLine: true, TextOnLine: false, SpaceLen: 0, WordLen: 0, BreakLine: false, RunRecalcInfoLast: null });
      api.beginRange(p, wrap, pr);
      run.Recalculate_Range(wrap, pr, 1);
      // Native Paragraph.private_RecalculateRange applies MoveToLBP after the run.
      if (wrap.MoveToLBP) run.ends[line] = wrap.LineBreakPos.Get(1);
      const planned = wrap.ComposerLine?.line;
      assert.equal(api.endRange(p, wrap), true, 'native consumed positions and measured widths must match');
      lines.push({ manual: wrap.BreakLine, text: text.slice(line ? run.ends[line - 1] : 0, run.ends[line]).trim(), plan: planned && plain(planned) });
      if (wrap.End) return lines;
    }
    assert.fail('native layout did not terminate');
  }
  return { api, p, pr, wrap, run, doc, layout, cx };
}

test('native Run consumes balanced endpoints for left, center and right without composer', () => {
  for (const Jc of [0, 1, 2]) {
    const f = fixture('aaa bbb ccc ddd', 11, { Jc });
    assert.equal(f.api.active(f.p), true);
    assert.deepEqual(f.layout().map(l => l.text), ['aaa bbb', 'ccc ddd']);
    assert.equal(f.api.stats(f.doc).reasons['plan-metric-mismatch'], undefined);
  }
});

test('manual breaks balance independent segments and native Run consumes each break once', () => {
  for (const text of ['aaa bbb ccc ddd\neee fff ggg hhh', '\naaa bbb ccc ddd\n\neee fff ggg hhh\n']) {
    const f = fixture(text);
    const lines = f.layout();
    assert.deepEqual(lines.map(l => l.text), text.startsWith('\n') ? ['', 'aaa bbb', 'ccc ddd', '', 'eee fff', 'ggg hhh', ''] : ['aaa bbb', 'ccc ddd', 'eee fff', 'ggg hhh']);
    assert.equal(lines.filter(l => l.manual).length, (text.match(/\n/g) || []).length);
    assert.equal(lines.at(-1).plan.last, true);
  }
});

test('numbering plans only after the native marker and suffix advance and replans when it changes', () => {
  const f = fixture('aaa bbb ccc ddd', 11, { NumPr: { NumId: 1 } });
  f.p.markerWidth = 5;
  f.api.beginRange(f.p, f.wrap, f.pr); assert.equal(f.wrap.ComposerLine, null);
  const lines = f.layout();
  assert.equal(lines[0].text, 'aaa'); assert.equal(lines.length, 2);
  f.p.markerWidth = 1;
  assert.deepEqual(f.layout().map(l => l.text), ['aaa bbb', 'ccc ddd']);
});

test('numbered balancing retains its cached plan while line zero waits for numbering width', () => {
  const f = fixture('aaa bbb ccc ddd', 11, { NumPr: { NumId: 1 } });
  f.api.numbering(f.p, f.wrap, f.pr, 1);
  const state = f.wrap.ComposerLine.state, count = f.api.stats(f.doc).plans;
  for (let pass = 0; pass < 3; pass++) {
    f.api.beginRange(f.p, f.wrap, f.pr);
    assert.equal(f.wrap.ComposerLine, null);
    assert.equal(f.api.hasPlan(f.p), true, 'waiting for the marker must retain the cached plan');
    f.api.numbering(f.p, f.wrap, f.pr, 1);
    assert.equal(f.wrap.ComposerLine.state, state);
    assert.equal(f.api.stats(f.doc).plans, count);
  }
  f.api.numbering(f.p, f.wrap, f.pr, 5);
  assert.equal(f.wrap.ComposerLine.line.to, 4);
  assert.equal(f.api.stats(f.doc).plans, count + 1);
});

test('numbering hook ignores balanced paragraphs without native numbering', () => {
  const f = fixture('aaa bbb ccc ddd');
  f.api.beginRange(f.p, f.wrap, f.pr);
  const line = f.wrap.ComposerLine, count = f.api.stats(f.doc).plans;
  f.api.numbering(f.p, f.wrap, f.pr, 5);
  assert.equal(f.wrap.ComposerLine, line);
  assert.equal(f.api.stats(f.doc).plans, count);
});

test('numbered balance fallback memo survives first-line and following-line recalculations', () => {
  for (const ParagraphComposer of [false, true]) {
    const f = fixture('aaa bbb ccc ddd eee fff ggg hhh', 11,
      { NumPr: { NumId: 1 }, ParagraphComposer, BalanceLines: encodeBalanceLines({ ...on, maxLines: 2 }) });
    f.api.numbering(f.p, f.wrap, f.pr, 1);
    const count = f.api.stats(f.doc).plans;
    assert.equal(count, 1);
    for (const line of [0, 1, 0, 0]) {
      f.wrap.Line = line;
      f.api.beginRange(f.p, f.wrap, f.pr);
      f.api.numbering(f.p, f.wrap, f.pr, 1);
      assert.equal(f.wrap.ComposerLine, null);
      assert.equal(f.api.stats(f.doc).plans, count, 'fallback must not rerun the solver');
    }
    f.api.numbering(f.p, f.wrap, f.pr, 2);
    assert.equal(f.api.stats(f.doc).plans, count + 1, 'a changed marker expires the fallback memo');
    f.pr.BalanceLines = encodeBalanceLines(on);
    f.api.numbering(f.p, f.wrap, f.pr, 2);
    assert.ok(f.wrap.ComposerLine.state.balance);
    assert.equal(f.api.stats(f.doc).plans, count + 2, 'a changed profile expires the fallback memo');
  }
});

test('any left, centered or right style balances without an outline level', () => {
  for (const [OutlineLvl, Jc] of [[undefined, 0], [undefined, 1], [undefined, 2], [9, 2]]) {
    const f = fixture('aaa bbb ccc ddd', 11, { OutlineLvl, Jc });
    assert.deepEqual(f.layout().map(l => l.text), ['aaa bbb', 'ccc ddd']);
    assert.ok(f.layout().every(l => l.plan));
  }
});

test('justified alignment, Bidi, tables and wrapping drawings preserve the stored profile but deactivate balancing', () => {
  for (const bad of [{ Jc: 3 }, { Jc: 4 }, { Bidi: true }]) {
    const f = fixture('aaa bbb ccc ddd', 11, bad);
    assert.equal(f.api.active(f.p), false); f.api.beginRange(f.p, f.wrap, f.pr); assert.equal(f.wrap.ComposerLine, null);
    assert.equal(f.pr.BalanceLines, encodeBalanceLines(on));
  }
  const f = fixture('aaa bbb ccc ddd'); f.p.IsTableCellContent = () => true; assert.equal(f.api.active(f.p), false);
  f.p.IsTableCellContent = () => false; f.doc.DrawingObjects.drawingObjects.push({ Use_TextWrap: () => true }); assert.equal(f.api.active(f.p), false);
});

test('a wrapping header or footer drawing deactivates balancing only when its band reaches the body frame', () => {
  const header = (t, b, extra = {}) => ({ Use_TextWrap: () => true, isHdrFtrChild: () => true, PageNum: 0,
    GraphicObj: { bounds: { t, b } }, Distance: { T: 0, B: 0 }, ...extra });
  for (const [drawing, active] of [
    [header(3, 27.7), true], // logo above a 30 mm top margin
    [header(272, 290), true], // footer object below a 267 mm body limit
    [header(3, 27.7, { Distance: { T: 0, B: 3 } }), false], // wrap distance reaches the body
    [header(20, 40), false], // header object hanging into the body
    [header(3, 27.7, { PageNum: undefined }), false], // unknown page stays conservative
    [header(3, 27.7, { GraphicObj: {} }), false], // unknown bounds stay conservative
    [header(3, 27.7, { Use_TextWrap: () => false }), true],
    [header(3, 27.7, { isHdrFtrChild: () => false }), false], // body anchors keep the old rule
  ]) {
    const f = fixture('aaa bbb ccc ddd', 11);
    f.doc.GetPageContentFrame = page => (assert.equal(page, 0), { X: 30, XLimit: 190, Y: 30, YLimit: 267 });
    f.doc.DrawingObjects.drawingObjects.push(drawing);
    assert.equal(f.api.active(f.p), active);
  }
});

test('cache includes the profile, with off and ineligible-count cases falling back to the original composer plan and cost', () => {
  const f = fixture('aaa bbb ccc ddd eee', 13, { ParagraphComposer: true });
  f.api.beginRange(f.p, f.wrap, f.pr); assert.equal(f.wrap.ComposerLine.line.to, 12);
  f.pr.BalanceLines = encodeBalanceLines({ ...on, shape: 1 });
  f.api.beginRange(f.p, f.wrap, f.pr); assert.equal(f.wrap.ComposerLine.line.to, 8);
  assert.equal(f.api.stats(f.doc).plans, 2);
  for (const text of ['aa bb cc dd ee ff gg', 'aaa', 'aaa bbb ccc ddd eee fff ggg hhh']) {
    const base = fixture(text, 7, { ParagraphComposer: true, BalanceLines: undefined });
    base.api.beginRange(base.p, base.wrap, base.pr); const expected = plain(base.wrap.ComposerLine.state.plan);
    for (const value of [encodeBalanceLines({ ...on, enabled: false }), 110206, encodeBalanceLines({ ...on, maxLines: 2 })]) {
      const f = fixture(text, 7, { ParagraphComposer: true, BalanceLines: value });
      f.api.beginRange(f.p, f.wrap, f.pr); assert.deepEqual(plain(f.wrap.ComposerLine.state.plan), expected);
    }
  }
});

test('lexical penalties recognize pt-BR short words and numbers followed by letter words', () => {
  for (const word of ['a', 'É', 'às', 'de', 'PARA', 'art.', 'n.º', 'nº', '§', 'R$', '10', '5']) {
    const f = fixture('longa ' + word + ' kg longa longa', 14, { BalanceLines: encodeBalanceLines({ ...on, avoidShort: true }) });
    f.api.beginRange(f.p, f.wrap, f.pr);
    const point = f.wrap.ComposerLine.model.points.find(p => p.offset === 7 + word.length);
    assert.equal(point.short, true, word);
  }
});

test('native paragraph Copy/Merge/Set/Compare/diffs/defaults preserve BalanceLines and inheritance', () => {
  const ParaPr = nativeParagraphProperties(styles), a = new ParaPr(), b = new ParaPr();
  assert.equal('BalanceLines' in a, true); assert.equal(a.BalanceLines, undefined);
  assert.equal(a.Is_Empty(), true);
  a.BalanceLines = encodeBalanceLines(on);
  assert.equal(a.Is_Empty(), false); assert.equal(a.Copy().BalanceLines, a.BalanceLines);
  b.Merge(a); assert.equal(b.BalanceLines, a.BalanceLines);
  b.Merge(new ParaPr()); assert.equal(b.BalanceLines, a.BalanceLines);
  assert.equal(a.Compare(b).BalanceLines, a.BalanceLines);
  assert.equal(a.Is_Equal(b), true);
  b.Set_FromObject(new ParaPr()); assert.equal(b.BalanceLines, undefined);
  assert.equal(a.Is_Equal(b), false); assert.equal(a.Is_Equal(b, true), true, 'body-only setting leaves native single-line thumbnails unchanged');
  assert.equal(a.Compare(b).BalanceLines, undefined); assert.equal(a.GetDiff(b).BalanceLines, a.BalanceLines);
  a.PrChange = b; assert.equal(a.GetDiffPrChange().BalanceLines, a.BalanceLines);
  b.Set_FromObject(a); assert.equal(b.BalanceLines, a.BalanceLines);
  b.InitDefault(); assert.equal(b.BalanceLines, 0);
});

test('native JSON and Serialize2 codecs round-trip the integer and reject invalid input', () => {
  const json = patched('word/fromToJSON.js'), binary = patched('word/Editor/Serialize2.js');
  const toJson = method(json, 'AscWord.CParaPr.prototype.ToJson = function', context);
  const fromJson = method(json, 'AscWord.CParaPr.prototype.FromJson = function', context);
  const start = binary.indexOf('var c_oSerProp_pPrType ='), end = binary.indexOf('\n};', start) + 3;
  const cx = { ...context, c_oSerPropLenType: { Long: 4 }, c_oSerConstants: { ReadOk: 0 } };
  vm.runInNewContext(binary.slice(start, end), cx);
  const write = method(binary, 'this.Write_pPr = function', cx);
  const readerStart = binary.indexOf('function Binary_pPrReader(');
  const read = method(binary.slice(readerStart), 'this.ReadContent = function', cx);
  for (const value of [undefined, encodeBalanceLines(on), encodeBalanceLines(balanceLinesDefaults)]) {
    const pr = { BalanceLines: value, IsEmptyBorders: () => true }, parsed = toJson.call(pr, true), restored = {};
    fromJson.call(restored, parsed, true); assert.equal(restored.BalanceLines, value);
    const bytes = [];
    write.call({ memory: { WriteByte: n => bytes.push(n), WriteLong: n => bytes.push(n) } }, { BalanceLines: value });
    assert.deepEqual(bytes, value === undefined ? [] : [57, 4, value]);
    if (value !== undefined) {
      const result = {}; read.call({ pPr: result, stream: { GetLong: () => bytes[2] } }, bytes[0], 4);
      assert.equal(result.BalanceLines, value);
    }
  }
  const bad = {};
  fromJson.call(bad, { balanceLines: 110206 }, true); assert.equal(bad.BalanceLines, undefined);
  read.call({ pPr: bad, stream: { GetLong: () => 110206 } }, 57, 4); assert.equal(bad.BalanceLines, undefined);
});

test('style editor reads, validates, writes and clears the single inherited native property', () => {
  const ParaPr = nativeParagraphProperties(styles), commands = fs.readFileSync('extensions/style-editor/plugin/commands.js', 'utf8');
  let stored = new ParaPr(), writes = 0; stored.Spacing.After = 7;
  const style = { Style: {}, GetType: () => 'paragraph', GetTextPr: () => ({}), GetParaPr: () => ({ ParaPr: stored.Copy() }),
    SetParaPr(value) { stored = value.ParaPr.Copy(); writes++; } };
  const document = { GetStyle: () => style, Document: { CustomProperties: { getAllProperties: () => [] } } };
  const run = (BalanceLines, preview = false) => vm.runInNewContext(commands + (preview ? '\nwriteStyle(Api, Asc.scope)' : '\nwriteStyle()'), {
    Api: { GetDocument: () => document }, AscWord: context.AscWord,
    Asc: { scope: { styleName: 'Heading', styleChanges: { paragraphNative: { BalanceLines } } } }
  });
  const valid = encodeBalanceLines(on);
  assert.equal(run(valid, true).validated, true); assert.equal(writes, 0);
  const result = run(valid); assert.equal(result.saved, true, result.error); assert.equal(stored.BalanceLines, valid);
  const read = vm.runInNewContext(commands + '\nnativePropertyReader(Api).paragraph(properties)', { Api: { GetDocument: () => document }, properties: stored });
  assert.equal(read.BalanceLines, valid);
  const before = writes; assert.ok(run(110206).error); assert.equal(writes, before);
  assert.equal(run(null).saved, true); assert.equal(stored.BalanceLines, undefined); assert.equal(stored.Spacing.After, 7);
});

test('out-of-limit manual segments stay native and later segments still balance', () => {
  const f = fixture('aaa bbb ccc ddd eee fff ggg hhh\naaa bbb ccc ddd', 11,
    { BalanceLines: encodeBalanceLines({ ...on, maxLines: 2 }) });
  const lines = f.layout();
  assert.deepEqual(lines.map(l => l.text), ['aaa bbb ccc', 'ddd eee fff', 'ggg hhh', 'aaa bbb', 'ccc ddd']);
  assert.ok(lines.slice(0, 3).every(l => l.plan === undefined));
  assert.ok(lines.slice(3).every(l => l.plan));
});

test('balanced paragraphs use the existing full-paragraph fast-layout guards', () => {
  const f = fixture('aaa bbb ccc ddd');
  const recalc = fs.readFileSync('validation/sources/sdkjs/word/Editor/Paragraph_Recalculate.js', 'utf8');
  f.cx.AscWord.LastLineAdjustment = { needsWholeParagraph: () => false };
  const fastRun = method(recalc, 'Paragraph.prototype.RecalculateFastRunRange = function', f.cx);
  assert.equal(fastRun.call(f.p, {}), -1);
  const fastWhole = method(recalc, 'Paragraph.prototype.Recalculate_FastWholeParagraph = function', f.cx);
  f.p.Pages = [];
  assert.deepEqual(plain(fastWhole.call(f.p)), []);
});

test('out-of-limit fallback is reused on following lines and expires when the profile changes', () => {
  for (const ParagraphComposer of [false, true]) {
    const f = fixture('aaa bbb ccc ddd eee fff ggg hhh', 11,
      { ParagraphComposer, BalanceLines: encodeBalanceLines({ ...on, maxLines: 2 }) });
    f.api.beginRange(f.p, f.wrap, f.pr);
    const count = f.api.stats(f.doc).plans;
    f.wrap.Line = 1; f.api.beginRange(f.p, f.wrap, f.pr);
    assert.equal(f.api.stats(f.doc).plans, count, 'no new measured model or solver per fallback line');
    assert.equal(f.api.hasPlan(f.p), ParagraphComposer);
    f.wrap.Line = 0; f.pr.BalanceLines = encodeBalanceLines(on);
    f.api.beginRange(f.p, f.wrap, f.pr);
    assert.ok(f.wrap.ComposerLine.state.balance);
    assert.equal(f.api.stats(f.doc).plans, count + 1);
  }
});

test('native hyphen opportunities are ignored throughout a balanced run, including its numbered first item', () => {
  for (const numbered of [false, true]) {
    const f = fixture('aaa bbb ccc ddd', 11, numbered ? { NumPr: { NumId: 1 } } : {});
    f.p.markerWidth = numbered ? 1 : 0;
    for (const item of f.run.Content) if (item.Type === f.cx.para_Text) item.isHyphenAfter = () => true;
    f.wrap.canPlaceAutoHyphenAfter = () => assert.fail('balanced lines must suppress native automatic hyphen choices');
    assert.deepEqual(f.layout().map(l => l.text), ['aaa bbb', 'ccc ddd']);
  }
});

test('bookmark and comment marks take no width and keep balanced titles and composed text active', () => {
  class Bookmark {} class Comment {}
  const marked = f => {
    f.cx.AscWord.CParagraphBookmark = Bookmark; f.cx.AscCommon.ParaComment = Comment;
    f.p.Content = [new Bookmark(), new Comment(), f.run, new Comment(), new Bookmark()];
    f.wrap.CurPos.Data = [2];
    return f;
  };
  // Heading with the TOC's _Toc bookmark around its text.
  const plainTitle = fixture('aaa bbb ccc ddd', 11), title = marked(fixture('aaa bbb ccc ddd', 11));
  assert.deepEqual(title.layout().map(l => l.text), plainTitle.layout().map(l => l.text));
  assert.deepEqual(title.layout().map(l => l.text), ['aaa bbb', 'ccc ddd']);
  assert.ok(title.layout().every(l => l.plan), 'every line follows the balanced plan');
  // Justified body text with a cross-reference bookmark uses the composer.
  const text = marked(fixture('aaa bbb ccc ddd', 11, { BalanceLines: undefined, OutlineLvl: undefined, Jc: 3, ParagraphComposer: true }));
  text.api.beginRange(text.p, text.wrap, text.pr);
  assert.ok(text.wrap.ComposerLine, 'a marked text paragraph is planned');
  assert.equal(text.api.active(text.p), true);
  // Any other non-run content still keeps the native layout.
  text.p.Content = [{}, text.run];
  assert.equal(text.api.active(text.p), false);
});

});
