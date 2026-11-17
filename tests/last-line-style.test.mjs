import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { lastLineProfile, encodeLastLineProfile, lastLineError } from '../extensions/style-editor/ui/src/last-line-profile.js';

const context = { AscWord: {} };
context.window = context;
vm.runInNewContext(await readFile(new URL('../extensions/paragraph-composer/last-line.js', import.meta.url), 'utf8'), context);
const engine = context.AscWord.LastLineAdjustment;
const choose = (profile, words, lines, count) => engine.choose(encodeLastLineProfile(profile), lines, words, count);
const on = { enabled: true, words: 3, min: 1, max: 3 };

test('stores disabled settings and initializes absent settings to the Figma defaults', () => {
  assert.deepEqual(lastLineProfile(undefined), { ...on, enabled: false });
  const off = { enabled: false, words: 2, min: 2, max: 5 };
  assert.deepEqual(lastLineProfile(encodeLastLineProfile(off)), off);
});

test('starts at the minimum and applies the first attempt that removes exactly one line', () => {
  const trials = [];
  assert.equal(choose({ ...on, min: 2, max: 4 }, 3, 4, n => {
    trials.push(n);
    return n === 3 ? 3 : 4;
  }), 3);
  assert.deepEqual(trials, [2, 3]);
});

test('honors both cutoffs and skips invalid ranges', () => {
  const trials = [];
  assert.equal(choose({ ...on, max: 2 }, 1, 4, n => { trials.push(n); return 4; }), 0);
  assert.deepEqual(trials, [1, 2]);
  for (const [profile, words, lines] of [[on, 4, 4], [on, 0, 4], [on, 1, 1], [{ ...on, enabled: false }, 1, 4], [{ ...on, min: 4 }, 1, 4]]) {
    assert.equal(choose(profile, words, lines, () => assert.fail('unexpected trial')), 0);
  }
  assert.match(lastLineError({ ...on, min: 4 }), /mínima/);
  assert.equal(lastLineError({ ...on, min: 3 }), '');
});

function noteLayout(kind, number = 7, { width, recordTrial } = {}) {
  class Reference {
    constructor(note, mark) { this.note = note; this.mark = mark; this.Number = 1; }
    GetCustomText() { return this.mark; }
    IsCustomMarkFollows() { return this.mark !== undefined; }
    IsText() { return false; }
    IsSpace() { return false; }
    IsParaEnd() { return false; }
  }
  class Endnote extends Reference {}
  class Run {
    constructor(content) { this.Content = content; }
    IsMathRun() { return false; }
    Get_CompiledPr() { return {}; }
    RecalcMeasure() {}
  }
  Object.assign(context, { AscCommon: {align_Justify: 3}, AscFonts: {}, recalcresult_NextElement: 1 });
  Object.assign(context.AscWord, { CRunFootnoteReference: Reference, ParaRun: Run, ContextualFirstLine: { applies: () => false } });
  const originalNote = {};
  const ref = new (kind === 'endnote' ? Endnote : Reference)(originalNote);
  Object.assign(ref, {Number: number, NumFormat: 7});
  const copies = [];
  const pr = { LastLineAdjustment: encodeLastLineProfile(on), ComposerWidthAdjustment: width, Jc: 3, Ind: {}, Spacing: {}, Copy() { return {...this}; } };
  const doc = { recalcId: 1, GetRecalcId() { return this.recalcId; }, StartNoHistoryMode() {}, EndNoHistoryMode() {}, IsTrackRevisions: () => false, GetDocumentSettings: () => ({ getCompatibilityMode: () => 15 }) };
  const section = { GetColumnCount: () => 1, GetGutter: () => 0, GetPageWidth: () => 145 };
  const p = {
    Content: [new Run([ref])], Parent: doc, GetLogicDocument: () => doc, Get_SectPr: () => section,
    Is_Inline: () => true, Get_SectionPr: () => undefined, IsEmpty: () => false, isAutoHyphenation: () => false,
    IsBalanceSingleByteDoubleByteWidth: () => false, Get_CompiledPr2: () => ({ParaPr: pr}),
    Get_CompiledPr: () => ({ParaPr: pr.Copy()}), CheckRunContent() {}, RecalcInfo: {NeedShapeText(){}},
    Copy(_doc, _drawing, options) {
      const note = options.CopyLayoutNoteReference(ref);
      copies.push(note);
      return {
        Content: [new Run([note])], RecalcInfo: {NeedShapeText() {}}, Reset() {}, ShapeText() {},
        HyphenateText() {}, SetIsRecalculated() {},
        private_RecalculatePage() { recordTrial?.(engine.isCountingLines(this)); return 1; },
        GetTextOnLine: () => 'ca.',
        GetLinesCount() {
          const condensed = engine.textPr({GetParagraph: () => this, IsParaEndRun: () => false}, {Copy: () => ({})}).Spacing;
          return condensed && note.Number < 10 ? 2 : 3;
        },
      };
    },
  };
  return {p, ref, originalNote, copies};
}

test('with width adjustment, only a verified line count can skip optical ranking', () => {
  const previous = context.AscWord.ParagraphComposer;
  try {
    context.AscWord.ParagraphOptical = {};
    for (const [cap, redistribution, matches, expected] of [
      [9, 10, true, [false, true]],
      [9, 10, false, [false, true, false]],
      [9, 0, false, [false, false]],
      [8, 10, false, [false, false]],
    ]) {
      const trials = [];
      context.AscWord.ParagraphComposer = {
        configuration: () => ({ widthAdjustment: cap & 1 ? .02 : 0, redistribution }),
        plannedLineCount: () => matches ? 2 : 3,
        invalidate() {},
      };
      const {p} = noteLayout('footnote', 7, { width: cap, recordTrial: mode => trials.push(mode) });
      engine.prepare(p);
      assert.equal(engine.reduction(p), 1);
      assert.deepEqual(trials, expected);
    }
  } finally {
    delete context.AscWord.ParagraphOptical;
    if (previous) context.AscWord.ParagraphComposer = previous;
    else delete context.AscWord.ParagraphComposer;
  }
});

for (const kind of ['footnote','endnote']) {
  test(`adjusts the last line with a detached ${kind} reference`, () => {
    const {p, ref, originalNote, copies} = noteLayout(kind);
    engine.prepare(p);
    assert.equal(engine.reduction(p), 1);
    assert.equal(copies.length, 1);
    assert.notEqual(copies[0], ref);
    assert.equal(copies[0].constructor, ref.constructor);
    assert.equal(copies[0].note, null);
    assert.equal(copies[0].Number, 7);
    assert.equal(copies[0].NumFormat, 7);
    assert.equal(ref.note, originalNote);
  });
}

test('rechecks a renumbered note and bounds reflow if the new break renumbers it again', () => {
  const {p, ref, copies} = noteLayout('footnote', 10);
  engine.prepare(p);
  assert.equal(engine.reduction(p), 0);
  assert.equal(engine.finish(p), false);
  ref.Number = 9;
  assert.equal(engine.finish(p), true);
  assert.equal(engine.reduction(p), 1);
  assert.equal(engine.restartPage(p, 1), true);
  assert.equal(engine.restartPage(p, 0), false);
  engine.prepare(p);
  assert.equal(copies.length, 2, 'the accepted measurement survives the rewind');
  ref.Number = 10;
  assert.equal(engine.finish(p), true);
  assert.equal(engine.reduction(p), 0);
  engine.restartPage(p, 0);
  ref.Number = 9;
  assert.equal(engine.finish(p), false);
  assert.equal(engine.reduction(p), 0);
});

for (const continued of [false, true]) {
  test(`a new layout reconsiders an unstable note on ${continued ? 'a continuation page' : 'the first page'}`, () => {
    const {p, ref, copies} = noteLayout('footnote', 10);
    engine.prepare(p);
    ref.Number = 9;
    assert.equal(engine.finish(p), true);
    engine.prepare(p);
    ref.Number = 8;
    assert.equal(engine.finish(p), true);
    engine.prepare(p);
    assert.equal(engine.reduction(p), 0);
    assert.equal(engine.finish(p), false);
    assert.equal(copies.length, 2, 'the same layout must keep the fallback');

    p.GetLogicDocument().recalcId++;
    if (!continued) engine.prepare(p);
    else assert.equal(engine.restartPage(p, 1), false);
    assert.equal(engine.finish(p), continued, 'rewind only if the first page was already laid out');
    assert.equal(engine.reduction(p), 1, 'the stable marker permits condensation in the new layout');
    assert.equal(copies.length, 3, 'retest even though the number stayed at the last measured value');
  });
}

test('native line alignment advances a detached note marker without registering a position', async () => {
  const path = 'validation/sources/sdkjs/word/Editor/Paragraph/recalc/align-recalc-state.js';
  const source = await readFile(new URL('../' + path, import.meta.url), 'utf8');
  const start = source.indexOf('AlignRecalcState.prototype.handleBidiFlowRunElement = function');
  const finish = source.indexOf('\n\tAlignRecalcState.prototype.', start + 1);
  assert.ok(start >= 0 && finish > start);
  const align = vm.runInNewContext('function AlignRecalcState() {}\n' + source.slice(start, finish)
    + '\nAlignRecalcState.prototype.handleBidiFlowRunElement', {
    para_Sym: 1, para_Text: 2, para_FootnoteReference: 3, para_FootnoteRef: 4,
    para_EndnoteReference: 5, para_EndnoteRef: 6, para_Separator: 7, para_ContinuationSeparator: 8
  });
  const state = { X: 10, LettersSkip: 0, JustifyWord: 0 };
  const run = { Get_CompiledPr: () => ({}) };
  for (const Type of [3, 5]) {
    const marker = { Type, GetWidth: () => 2, SetWidthVisible(width) { this.visibleWidth = width; }, GetFootnote: () => null };
    align.call(state, [Type, marker, run]);
    assert.equal(marker.visibleWidth, 2);
  }
  assert.equal(state.X, 14);
});
