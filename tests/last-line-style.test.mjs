import './style-i18n-fixture.mjs';
import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Paragraph_Recalculate.js');
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import vm from './style-i18n-fixture.mjs';
import { lastLineProfile, encodeLastLineProfile, lastLineError } from '../extensions/style-editor/ui/src/last-line-profile.js';

const context = { AscWord: {} };
context.window = context;
vm.runInNewContext(await readFile(new URL('../extensions/paragraph-composer/engine.js', import.meta.url), 'utf8'), context);
vm.runInNewContext(await readFile(new URL('../extensions/paragraph-composer/last-line.js', import.meta.url), 'utf8'), context);
const engine = context.AscWord.LastLineAdjustment;
const on = { enabled: true, words: 3, min: 1, max: 3 };

test('stores disabled settings and initializes absent settings to the Figma defaults', () => {
  assert.deepEqual(lastLineProfile(undefined), { ...on, enabled: false });
  const off = { enabled: false, words: 2, min: 2, max: 5 };
  assert.deepEqual(lastLineProfile(encodeLastLineProfile(off)), off);
});

test('starts at the minimum and applies the first attempt that removes exactly one line', () => {
  const f = nativeLayout({profile: {...on, min: 2, max: 4}, result: n => ({lines: n === 3 ? 3 : 4, words: 3})});
  assert.equal(f.layout(), 3);
  assert.deepEqual(f.passes, [0, 2, 3]);
});

test('honors both cutoffs and skips invalid ranges', () => {
  const f = nativeLayout({profile: {...on, max: 2}, result: () => ({lines: 4, words: 1})});
  assert.equal(f.layout(), 0);
  assert.deepEqual(f.passes, [0, 1, 2, 0]);
  for (const [profile, words, lines] of [[on, 4, 4], [on, 0, 4], [on, 1, 1], [{ ...on, enabled: false }, 1, 4], [{ ...on, min: 4 }, 1, 4]]) {
    const f = nativeLayout({profile, result: () => ({lines, words})});
    assert.equal(f.layout(), 0);
    assert.deepEqual(f.passes, [0]);
  }
  assert.match(lastLineError({ ...on, min: 4 }), /mínima/);
  assert.equal(lastLineError({ ...on, min: 3 }), '');
});

// Model native passes, not copies: layout owns content and all side effects.
function nativeLayout({ profile = on, result, pr = {}, content = [] } = {}) {
  Object.assign(context, { AscCommon: { align_Justify: 3 } });
  const properties = { LastLineAdjustment: encodeLastLineProfile(profile), Jc: 3, ...pr };
  const document = { epoch: 1, GetRecalcId() { return this.epoch; }, GetDocumentContentForRecalcInfo() { return this; } };
  let current = { lines: 3, words: 1, fragment: false };
  let measurements = 0;
  const p = {
    Content: content, Parent: document, Pages: [{EndLine: 2}],
    GetLogicDocument: () => document,
    IsEmptyPage(i) { return !this.Pages[i] || this.Pages[i].EndLine < (this.Pages[i].StartLine || 0); },
    Get_CompiledPr2: () => ({ ParaPr: properties }),
    GetLinesCount: () => current.lines,
    GetTextOnLine: () => current.text ?? Array(current.words).fill('word').join(' '),
    Get_StartRangePos2: () => ({}),
    GetPrevRunElement: () => ({ IsTemporaryHyphenAfter: () => current.fragment, GetCodePoint: () => current.code }),
    RecalcInfo: { ShapeText: false, NeedShapeText() { this.ShapeText = true; } },
    CheckRunContent(fn) { measurements++; fn({ RecalcMeasure() {} }); },
    Copy() { assert.fail('native layout must never clone document elements'); },
  };
  const passes = [];
  function pass(page = 0, continuing = false) {
    if (engine.isFirstPage(p, page)) engine.prepare(p);
    const tenth = engine.reduction(p);
    passes.push(tenth);
    current = result ? result(tenth) : { lines: tenth ? 2 : 3, words: 1, fragment: false };
    p.Lines = Array.from({length: current.lines}, () => ({Ranges: current.ranges || [{X: 0, XEnd: 100}]}));
    p.RecalcInfo.ShapeText = false;
    return engine.finish(p, continuing);
  }
  function layout() {
    for (let count = 0; count < 205; count++) if (!pass()) return engine.reduction(p);
    assert.fail('native retry must be bounded by the user range');
  }
  return { p, document, properties, passes, pass, layout, measurements: () => measurements };
}

test('a native pass uses the actual line count and rejects a lone hyphenated tail', () => {
  const f = nativeLayout({ result: tenth => ({ lines: tenth ? 2 : 3, words: 1, fragment: tenth === 1 }) });
  assert.equal(f.layout(), 2);
  assert.deepEqual(f.passes, [0, 1, 2]);
});

test('an existing lone tail starts the search but a candidate must eliminate it', () => {
  const f = nativeLayout({ result: tenth => ({ lines: tenth ? 2 : 3, words: 1, fragment: tenth < 2 }) });
  assert.equal(f.layout(), 2);
});

test('unsuccessful reductions restore native spacing in one final pass', () => {
  const f = nativeLayout({ result: tenth => ({ lines: tenth ? 2 : 3, words: 1, fragment: true }) });
  assert.equal(f.layout(), 0);
  assert.deepEqual(f.passes, [0, 1, 2, 3, 0]);
});

test('the smallest candidate must remove exactly one native line', () => {
  const f = nativeLayout({ result: tenth => ({ lines: tenth === 1 ? 1 : tenth === 2 ? 2 : 3, words: 1 }) });
  assert.equal(f.layout(), 2);
});

test('new native recalculations cannot reuse a decision from stale layout context', () => {
  let succeeds = true;
  const f = nativeLayout({ result: tenth => ({ lines: succeeds && tenth ? 2 : 3, words: 1 }) });
  assert.equal(f.layout(), 1);
  succeeds = false;
  f.document.epoch++;
  assert.equal(f.layout(), 0);
  assert.deepEqual(f.passes, [0, 1, 1, 0, 1, 2, 3, 0]);
});

test('text/style invalidation and a newly loaded font remeasure in the same native epoch', () => {
  for (const invalidate of [f => engine.invalidate(f.p), f => f.p.RecalcInfo.NeedShapeText(), f => f.properties.LastLineAdjustment = encodeLastLineProfile({...on, min: 2})]) {
    const f = nativeLayout();
    f.layout();
    invalidate(f);
    f.pass();
    assert.equal(f.passes[2], 0);
  }
});

test('a note or wrapping change cannot keep a candidate with a different line count', () => {
  let lines = 2;
  const f = nativeLayout({ result: tenth => ({ lines: tenth ? lines : 3, words: 1 }) });
  assert.equal(f.layout(), 1);
  lines = 3;
  assert.equal(f.layout(), 0);
  assert.deepEqual(f.passes, [0, 1, 1, 0, 1, 2, 3, 0]);
});

test('native retries rewind across all continuation pages', () => {
  const f = nativeLayout();
  assert.equal(f.pass(), true);
  assert.equal(engine.restartPage(f.p, 2), true);
  assert.equal(engine.restartPage(f.p, 1), true);
  assert.equal(engine.restartPage(f.p, 0), false);
  assert.equal(f.pass(), false);
  assert.equal(engine.restartPage(f.p, 1), false);
  f.document.epoch++;
  assert.equal(engine.restartPage(f.p, 1), false);
});

test('letter reduction adds to direct spacing without mutating any other formatting', () => {
  const f = nativeLayout(); f.layout();
  const base = { Spacing: 1.25, FontSize: 12, Bold: true, Color: {r: 1}, Copy() { return {...this}; } };
  const run = { GetParagraph: () => f.p, IsParaEndRun: () => false };
  const adjusted = engine.textPr(run, base);
  assert.equal(adjusted.Spacing, 1.25 - 25.4 / 720);
  assert.equal(base.Spacing, 1.25);
  assert.equal(adjusted.Color, base.Color);
  assert.equal(adjusted.Bold, base.Bold);
  assert.equal(engine.textPr({...run, IsParaEndRun: () => true}, base), base);
});

test('disabled paragraphs do not enumerate content, measure or inspect layout', () => {
  const f = nativeLayout({profile: {...on, enabled: false}});
  f.p.CheckRunContent = f.p.GetLinesCount = () => assert.fail('inactive work');
  engine.prepare(f.p);
  assert.equal(engine.finish(f.p), false);
  assert.equal(engine.needsWholeParagraph(f.p, f.properties), false);
});

test('disabling restores measurement and removes the derived state', () => {
  const f = nativeLayout(); f.layout();
  const before = f.measurements();
  f.properties.LastLineAdjustment = 0;
  engine.prepare(f.p);
  assert.equal(engine.reduction(f.p), 0);
  assert.equal(f.measurements(), before + 1);
});

test('header/footer paragraphs keep native spacing without derived state', () => {
  for (const restore of [false, true]) {
    const f = nativeLayout();
    const base = {Spacing: 1};
    const run = {GetParagraph: () => f.p, IsParaEndRun: () => false};
    f.p.Parent.IsHdrFtr = checkParent => { assert.equal(checkParent, true); return {}; };
    f.p.CheckRunContent = f.p.GetLinesCount = () => assert.fail('header/footer work');
    if (restore) engine.load(f.p, null); else engine.prepare(f.p);
    assert.equal(engine.save(f.p), null);
    assert.equal(engine.finish(f.p), false);
    assert.equal(engine.textPr(run, base), base);
    assert.equal(engine.needsWholeParagraph(f.p, f.properties), false);
  }
});

test('excluding an adjusted header/footer remeasures and discards even dirty state', () => {
  for (const restore of [false, true]) for (const pending of [false, true]) {
    const f = nativeLayout();
    if (pending) f.pass(); else f.layout();
    const snapshot = engine.save(f.p), before = f.measurements();
    const base = {Spacing: 1};
    f.p.Parent.IsHdrFtr = () => true;
    engine.invalidate(f.p);
    if (restore) engine.load(f.p, snapshot); else engine.prepare(f.p);
    assert.equal(f.measurements(), before + 1);
    assert.equal(engine.save(f.p), null);
    assert.equal(engine.textPr({GetParagraph: () => f.p, IsParaEndRun: () => false}, base), base);
  }
  const f = nativeLayout();
  f.layout();
  const snapshot = engine.save(f.p);
  f.p.Parent.IsHdrFtr = () => true;
  engine.prepare(f.p);
  const before = f.measurements();
  engine.load(f.p, snapshot);
  assert.equal(f.measurements(), before + 1, 'an excluded snapshot also restores native measurement without prior state');
  assert.equal(engine.save(f.p), null);
});

test('header/footer eligibility guards missing parents and missing methods', () => {
  for (const parent of [undefined, {}]) {
    const f = nativeLayout();
    f.p.Parent = parent;
    engine.prepare(f.p);
    assert.notEqual(engine.save(f.p), null);
    engine.load(f.p, null);
    assert.notEqual(engine.save(f.p), null);
  }
});

for (const [name, text, count] of [
  ['punctuation', '“tail...”', 1], ['only punctuation', '… — !', 0],
  ['nonbreaking spaces', 'one\u00a0two', 2], ['nonbreaking hyphen', 'one\u2011two', 1],
  ['combining marks', 'ação', 1], ['emoji next to words', 'tail 😀', 1],
]) test(`word counting: ${name}`, () => {
  const f = nativeLayout({result: () => ({lines: 2, text})}); f.pass();
  assert.equal(engine.summary(f.p).words, count);
});

// Eligibility deliberately has no content whitelist. The native engine lays
// out each element/context, including revisions and non-body paragraphs.
// Headers/footers are excluded by eligible(): their per-page snapshots are
// restored at draw time without recalculation.
const inventory = [
  'plain and mixed fonts/sizes/bold/italic/small caps/caps/super/subscript/spacing/highlight/colors',
  'bullets', 'numbered and multilevel lists', 'ParaHyperlink', 'HYPERLINK complex field',
  'ParaField', 'PAGE', 'NUMPAGES', 'DATE', 'REF', 'TOC', 'SEQ', 'footnote reference', 'endnote reference',
  'comment ranges and marks', 'bookmarks', 'SDT plain text', 'SDT rich text', 'SDT dropdown',
  'SDT date', 'SDT checkbox', 'inline image', 'inline shape', 'inline chart',
  'anchored drawing wrapped nearby', 'anchored drawing wrapped elsewhere', 'anchored drawing without wrapping',
  'left tab', 'center tab', 'right tab', 'decimal tab and leaders', 'soft break', 'page break', 'column break',
  'nonbreaking space/hyphen', 'optional hyphen', 'symbols/special characters/emoji', 'ParaMath',
  'insertions/deletions shown', 'track mode on', 'revision move', 'permission range',
  'paragraph spanning pages', 'contextual first-line indent', 'keep-lines', 'keep-next', 'widow control',
  'drop cap/frame', 'table cell', 'footnote body', 'endnote body', 'text box/shape',
  'multicolumn', 'gutter', 'RTL/complex script', 'section break',
];
for (const name of inventory) test(`native eligibility: ${name}`, () => {
  const f = nativeLayout({pr: {Bidi: name === 'RTL/complex script'}, content: [{kind: name}]});
  assert.equal(f.layout(), 1);
  assert.deepEqual(f.passes, [0, 1]);
});

test('empty and single-line paragraphs finish without reductions', () => {
  for (const [lines, words] of [[1, 0], [1, 1], [2, 0], [3, 4]]) {
    const f = nativeLayout({result: () => ({lines, words})});
    assert.equal(f.layout(), 0);
    assert.deepEqual(f.passes, [0]);
  }
});

test('real invalidation abandons an incomplete candidate instead of continuing stale layout', () => {
  const f = nativeLayout();
  assert.equal(f.pass(), true);
  f.document.epoch++;
  engine.invalidate(f.p);
  assert.equal(f.pass(), true);
  assert.deepEqual(f.passes, [0, 0]);
});

test('combining accents and discretionary hyphens do not split lexical words', () => {
  for (const text of ['ac\u0327a\u0303o', 'compo\u00adsição']) {
    const f = nativeLayout({result: () => ({lines: 2, text})}); f.pass();
    assert.equal(engine.summary(f.p).words, 1);
  }
});

test('the native retry flag works in document contents and section-break paragraphs', { skip }, async () => {
  const source = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Paragraph_Recalculate.js', import.meta.url), 'utf8');
  const start = source.indexOf('Paragraph.prototype.Recalculate_Page = function');
  const end = source.indexOf('\nParagraph.prototype.', start + 1);
  let finished = 0;
  const scope = {AscWord: {LastLineAdjustment: {restartPage: (p, page) => page > 0 && !p.emptyFirstPage,
    isFirstPage: (p, page) => page === 0 || p.emptyFirstPage, prepare() {}, finish() { finished++; return true; }}},
    AscCommon: {}, recalcresult_NextElement: 1, recalcresult_PrevPage: 2, recalcresult_CurPage: 4,
    recalcresult_NextSection: 256, recalcresult_NextPage: 8, recalcresultflags_Column: 65536};
  scope.window = scope;
  const recalc = vm.runInNewContext('function Paragraph() {}\n' + source.slice(start, end) + '\nParagraph.prototype.Recalculate_Page', scope);
  for (const section of [false, true]) {
    const p = {CalculatedFrame: null, CurPos: {}, FontMap: {}, Sections: [{}],
      Parent: {RecalcInfo: {Reset_WidowControl() {}}}, ShapeText() {}, HyphenateText() {}, Clear_NearestPosArray() {},
      SetIsRecalculated() {}, RequestSpellCheck() {}, RecalculateEndInfo() {}, private_RecalculatePage: () => 1,
      private_CheckColumnBreak() {}, UpdateLineNumbersInfo() {}, Get_SectionPr: () => section};
    const document = {RecalcInfo: p.Parent.RecalcInfo}; p.GetLogicDocument = () => document;
    assert.equal(recalc.call(p, 0, true, false), 4, 'Column aliases Footnotes in CDocumentContent and must not be set here');
    // With a pending rewind, the entry hook returns before laying out page 1.
    assert.equal(recalc.call(p, 1, true, false), 65538);
    p.emptyFirstPage = true;
    assert.equal(recalc.call(p, 1, true, false), 4, 'retry the first page containing lines locally');
    p.Parent = document;
    assert.equal(recalc.call(p, 0, true, false), 65540, 'the document must retain its current column/start index');
  }
  assert.equal(finished, 6);
});

test('native layout snapshots restore the matching derived spacing and do not alias retry state', () => {
  const f = nativeLayout();
  const off = engine.save(f.p);
  assert.equal(off, null);
  f.layout();
  const adjusted = engine.save(f.p);
  engine.load(f.p, off);
  assert.equal(engine.reduction(f.p), 0);
  engine.load(f.p, adjusted);
  assert.equal(engine.reduction(f.p), 1);
  engine.invalidate(f.p);
  f.document.epoch++;
  f.pass();
  assert.equal(adjusted.phase, undefined);
  assert.equal(adjusted.dirty, undefined);
  engine.load(f.p, adjusted);
  assert.equal(engine.reduction(f.p), 1);
});

test('a changed wrap after acceptance searches the full range from a fresh baseline', () => {
  let moved = false;
  const f = nativeLayout({result: tenth => ({lines: tenth && (!moved || tenth >= 2) ? 2 : 3, words: 1})});
  assert.equal(f.layout(), 1);
  moved = true;
  assert.equal(f.layout(), 2);
  assert.deepEqual(f.passes, [0, 1, 1, 0, 1, 2]);
});

test('multipage nested content remains native when its parent cannot rewind the paragraph', () => {
  const f = nativeLayout();
  f.p.Parent = {GetDocumentContentForRecalcInfo() { return this; }};
  f.p.Pages = [{StartLine: 0, EndLine: 1}, {StartLine: 2, EndLine: 2}];
  assert.equal(f.layout(), 0);
  assert.deepEqual(f.passes, [0]);
  assert.equal(engine.save(f.p).rewind, undefined);
});

test('multipage block content controls reuse the native document recalc owner', () => {
  const f = nativeLayout();
  f.p.Parent = {GetDocumentContentForRecalcInfo: () => f.document};
  f.p.Pages = [{}, {}, {}];
  assert.equal(f.layout(), 1);
  assert.deepEqual(f.passes, [0, 1]);
});

test('a settled adjustment survives unrelated document recalculations in one pass', () => {
  const f = nativeLayout();
  f.layout();
  const before = f.measurements();
  for (let i = 0; i < 3; i++) {
    f.document.epoch++;
    assert.equal(f.pass(), false);
    assert.equal(engine.reduction(f.p), 1);
  }
  assert.deepEqual(f.passes, [0, 1, 1, 1, 1]);
  assert.equal(f.measurements(), before);
});

test('an unchanged continuation never walks back after an unrelated edit', () => {
  const f = nativeLayout(); f.layout();
  f.document.epoch++;
  for (const page of [20, 10, 1]) assert.equal(engine.restartPage(f.p, page), false);
});

test('an unsuccessful search caches its native baseline summary across recalculations', () => {
  const f = nativeLayout({result: () => ({lines: 3, words: 1, fragment: true})});
  f.layout();
  const before = f.passes.length;
  f.document.epoch++;
  assert.equal(f.pass(), false);
  assert.equal(f.passes.length, before + 1);
  assert.equal(engine.reduction(f.p), 0);
});

test('a no-adjustment decision rechecks both word count and fragment status', () => {
  for (const [words, change] of [[4, result => result.words = 1], [1, result => result.fragment = true]]) {
    const result = {lines: 3, words, fragment: false};
    const f = nativeLayout({result: () => result});
    f.layout();
    change(result);
    f.pass();
    const state = engine.save(f.p);
    assert.equal(state.baseline.words, result.words);
    assert.equal(state.baseline.fragment, result.fragment);
    assert.equal(engine.isRewinding(f.p), result.words <= 3);
  }
});

test('a changed native context searches from a fresh baseline rather than the old line count', () => {
  let moved = false;
  const f = nativeLayout({result: tenth => ({lines: (moved ? 5 : 3) - (tenth ? 1 : 0), words: 1})});
  f.layout();
  moved = true;
  assert.equal(f.layout(), 1);
  assert.deepEqual(f.passes, [0, 1, 1, 0, 1]);
  assert.equal(engine.save(f.p).baseline.lines, 5);
});

test('an interrupted rollback remeasures even though its requested tenth is zero', () => {
  const f = nativeLayout({profile: {...on, max: 1}, result: () => ({lines: 3, words: 1})});
  f.pass(); f.pass();
  assert.equal(engine.reduction(f.p), 0);
  assert.equal(engine.isRewinding(f.p), true);
  const before = f.measurements();
  f.document.epoch++;
  engine.invalidate(f.p);
  f.pass();
  assert.equal(f.measurements(), before + 1);
});

test('native shaping requests resume a pending candidate with unchanged font streams', () => {
  const f = nativeLayout(); f.pass();
  f.p.RecalcInfo.NeedShapeText();
  f.pass();
  assert.deepEqual(f.passes, [0, 1]);
});

test('changed geometry cannot retain an unnecessary reduction against a stale baseline', () => {
  let widened = false;
  const f = nativeLayout({result: tenth => ({lines: widened ? 2 : tenth ? 2 : 3, words: widened ? 4 : 1})});
  f.p.Pages[0].X = 0; f.p.Pages[0].XLimit = 100;
  assert.equal(f.layout(), 1);
  widened = true; f.p.Pages[0].XLimit = 150;
  assert.equal(f.layout(), 0);
  assert.equal(engine.save(f.p).baseline.lines, 2);
});

test('a moved external wrap remeasures the baseline even when page bounds and adjusted line count stay equal', () => {
  for (const ranges of [[{X: 20, XEnd: 100}], [{X: 0, XEnd: 80}], [{X: 0, XEnd: 40}, {X: 60, XEnd: 100}]]) {
    let moved = false;
    const f = nativeLayout({result: tenth => ({lines: moved || tenth ? 2 : 3, words: moved ? 4 : 1,
      ranges: moved ? [{X: 0, XEnd: 100}] : ranges})});
    f.p.Pages[0].X = 0; f.p.Pages[0].XLimit = 100;
    assert.equal(f.layout(), 1);
    assert.equal(f.pass(), false, 'unchanged ranges reuse the accepted reduction');
    const snapshot = engine.save(f.p);
    engine.load(f.p, snapshot);
    moved = true;
    assert.equal(f.layout(), 0, 'native layout now has two lines without any reduction');
    assert.equal(engine.save(f.p).baseline.lines, 2);
    assert.deepEqual(f.passes, [0, 1, 1, 1, 0]);
  }
});

test('switching active header snapshots remeasures runs before replacing the measured tenth', () => {
  let adjusted = false;
  const f = nativeLayout({result: tenth => ({lines: adjusted && tenth === 3 ? 2 : 3, words: adjusted ? 1 : 4})});
  f.layout();
  const native = engine.save(f.p);
  adjusted = true; engine.invalidate(f.p); f.layout();
  const reduced = engine.save(f.p);
  assert.equal(reduced.measuredTenth, 3);
  let before = f.measurements();
  engine.load(f.p, native);
  assert.equal(engine.reduction(f.p), 0);
  assert.equal(f.measurements(), before + 1);
  before = f.measurements();
  engine.load(f.p, reduced);
  assert.equal(engine.reduction(f.p), 3);
  assert.equal(f.measurements(), before + 1);
});

test('an inactive snapshot restore remeasures currently reduced runs even when the snapshot was native', () => {
  const f = nativeLayout();
  const native = engine.save(f.p);
  f.layout();
  f.properties.Jc = 0;
  const before = f.measurements();
  engine.load(f.p, native);
  assert.equal(engine.reduction(f.p), 0);
  assert.equal(f.measurements(), before + 1);
});

test('detached paragraphs never rewind without a logic document', () => {
  for (const accepted of [false, true]) {
    const f = nativeLayout();
    if (accepted) f.layout(); else f.pass();
    f.p.GetLogicDocument = () => null;
    f.p.Parent = {GetDocumentContentForRecalcInfo: () => null};
    assert.equal(engine.restartPage(f.p, 1), false);
  }
});

test('finishing a detached paragraph returns false without reading the recalc id', () => {
  const f = nativeLayout(); f.layout();
  f.p.GetLogicDocument = () => null;
  assert.equal(engine.finish(f.p, false), false);
  assert.equal(engine.finish(f.p, true), false);
});

test('a width change during a candidate also requires a fresh native baseline', () => {
  let widened = false;
  const f = nativeLayout({result: tenth => ({lines: widened ? 2 : tenth ? 2 : 3, words: widened ? 4 : 1})});
  f.p.Pages[0].X = 0; f.p.Pages[0].XLimit = 100;
  f.pass(); widened = true; f.p.Pages[0].XLimit = 150;
  assert.equal(f.layout(), 0);
});

test('removing a trailing page at the same width does not invalidate a successful candidate', () => {
  const f = nativeLayout({result: tenth => {
    f.p.Pages = tenth ? [{X: 0, XLimit: 100, StartLine: 0, EndLine: 1}]
      : [{X: 0, XLimit: 100, StartLine: 0, EndLine: 1}, {X: 0, XLimit: 100, StartLine: 2, EndLine: 2}];
    return {lines: tenth ? 2 : 3, words: 1};
  }});
  assert.equal(f.layout(), 1);
  assert.equal(f.pass(), false);
  assert.deepEqual(f.passes, [0, 1, 1]);
});

test('font stream append and replacement expire a decision and a pending search', () => {
  context.AscFonts = {g_fonts_streams: []};
  try {
    for (const pending of [false, true]) for (const replace of [false, true]) {
      const f = nativeLayout();
      if (pending) f.pass(); else f.layout();
      if (replace) context.AscFonts.g_fonts_streams = [{}]; else context.AscFonts.g_fonts_streams.push({});
      f.pass();
      assert.equal(f.passes.at(-1), 0);
    }
  } finally { delete context.AscFonts; }
});

test('oscillating context has bounded re-searches then native spacing until the next recalc', () => {
  let lines = 3;
  const f = nativeLayout({result: tenth => ({lines: lines - (tenth ? 1 : 0), words: 1})});
  assert.equal(f.layout(), 1);
  for (let i = 0; i < 8; i++) {
    lines = i % 2 ? 3 : 4;
    assert.equal(f.layout(), 1);
  }
  for (let i = 0; i < 8; i++) {
    lines = i % 2 ? 3 : 4;
    assert.equal(f.layout(), 0);
  }
  assert.ok(f.passes.length < 40);
  f.document.epoch++;
  assert.equal(f.layout(), 1);
});

test('loading a header page snapshot cannot erase pending content invalidation', () => {
  const f = nativeLayout(); f.layout();
  const snapshot = engine.save(f.p);
  engine.invalidate(f.p); engine.load(f.p, snapshot);
  f.pass();
  assert.equal(f.passes.at(-1), 0);
  assert.deepEqual(Object.keys(snapshot).sort(), ['baseline', 'geometry', 'measuredTenth', 'tenth']);
});

test('dirty snapshot restores compare against current measured runs rather than the requested tenth', () => {
  for (const invalidate of [f => engine.invalidate(f.p),
    f => f.properties.LastLineAdjustment = encodeLastLineProfile({...on, max: 4})]) {
    const f = nativeLayout(); f.layout();
    const snapshot = engine.save(f.p);
    engine.load(f.p, {...snapshot, measuredTenth: 0});
    invalidate(f);
    const before = f.measurements();
    assert.equal(snapshot.measuredTenth, engine.reduction(f.p));
    engine.load(f.p, snapshot);
    assert.equal(f.measurements(), before + 1);
    engine.load(f.p, snapshot);
    assert.equal(f.measurements(), before + 1, 'matching measured values need no additional measurement');
  }
});

test('an ignored snapshot remeasures native runs restored with different spacing', () => {
  const f = nativeLayout(); f.layout();
  const snapshot = engine.save(f.p);
  f.properties.LastLineAdjustment = 0; engine.prepare(f.p);
  const before = f.measurements();
  engine.load(f.p, snapshot);
  assert.equal(engine.reduction(f.p), 0);
  assert.equal(f.measurements(), before + 1);
});

test('a skipped middle page does not make the next continuation a first page', () => {
  const f = nativeLayout(); f.layout();
  f.p.Pages = [{StartLine: 0, EndLine: 0}, {StartLine: 0, EndLine: -1}, {StartLine: 1, EndLine: 2}];
  assert.equal(engine.isFirstPage(f.p, 2), false);
  engine.invalidate(f.p);
  assert.equal(engine.restartPage(f.p, 2), true);
});

test('a nested paragraph with leading empty pages still has one content page', () => {
  const f = nativeLayout(); f.p.Parent = {GetDocumentContentForRecalcInfo() { return this; }};
  f.p.Pages = [{StartLine: 0, EndLine: -1}, {StartLine: 0, EndLine: 2}];
  assert.equal(f.layout(), 1);
});

test('retries preserve native placement across leading pages without lines', () => {
  const f = nativeLayout();
  f.p.Pages = [{EndLine: -1}, {EndLine: -1}, {EndLine: 2}];
  f.pass();
  assert.equal(engine.restartPage(f.p, 2), false);
  assert.equal(f.pass(2), false);
  assert.deepEqual(f.passes, [0, 1]);
  assert.equal(engine.reduction(f.p), 1);
  engine.invalidate(f.p);
  assert.equal(engine.restartPage(f.p, 2), false);
  f.pass(2);
  assert.equal(f.passes[2], 0);
});

test('nested candidate overflow restores native spacing before entering a second page', () => {
  for (const revisit of [false, true]) {
    const f = nativeLayout();
    f.p.Parent = {GetDocumentContentForRecalcInfo() { return this; }};
    f.p.Pages = [{StartLine: 0, EndLine: 2}];
    if (revisit) f.layout(); else f.pass();
    assert.equal(f.pass(0, true), true, 'retry the current first page with native spacing');
    assert.equal(engine.reduction(f.p), 0);
    assert.equal(engine.restartPage(f.p, 1), false, 'the container cannot propagate PrevPage');
    assert.equal(f.pass(), false);
    assert.equal(engine.reduction(f.p), 0);
    assert.equal(engine.isRewinding(f.p), false);
  }
});

test('settled reductions avoid last-line text work unless a hyphen boundary needs checking', () => {
  const f = nativeLayout();
  let reads = 0;
  const text = f.p.GetTextOnLine;
  f.p.GetTextOnLine = () => { reads++; return text(); };
  f.layout(); f.pass();
  assert.equal(reads, 1, 'only the native baseline needs its word count');
  const tail = nativeLayout({result: tenth => ({lines: tenth ? 2 : 3, words: 2, fragment: true})});
  assert.equal(tail.layout(), 1, 'two words after a hyphen are not an isolated fragment');
});

test('missing pages do not become a valid first-page retry through native empty-page semantics', () => {
  const f = nativeLayout(); f.layout();
  f.p.Pages = [undefined, {StartLine: 0, EndLine: 2}];
  assert.equal(f.p.IsEmptyPage(0), true);
  assert.equal(engine.isFirstPage(f.p, 1), false);
});

test('matching snapshots preserve measured runs and the cached character properties', () => {
  const f = nativeLayout(); f.layout();
  const run = {GetParagraph: () => f.p, IsParaEndRun: () => false};
  const base = {Spacing: 1, Copy() { return {...this}; }};
  const adjusted = engine.textPr(run, base), snapshot = engine.save(f.p), before = f.measurements();
  engine.load(f.p, snapshot);
  assert.equal(engine.textPr(run, base), adjusted);
  engine.invalidate(f.p); engine.load(f.p, snapshot);
  assert.equal(f.measurements(), before, 'dirty content alone does not change the restored spacing');
  engine.load(f.p, {...snapshot, measuredTenth: 0});
  assert.equal(f.measurements(), before + 1, 'different restored spacing requires native measurement');
});

test('instruction-text hyphens retain their code-point semantics despite the base IsHyphen helper', () => {
  const f = nativeLayout({result: () => ({lines: 3, words: 1})});
  f.p.GetPrevRunElement = () => ({GetCodePoint: () => 0x002D, IsHyphen: () => false});
  f.pass();
  assert.equal(engine.summary(f.p).fragment, true, 'ParaInstrText inherits the false base helper');
});
