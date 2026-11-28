import test from 'node:test';
import assert from 'node:assert/strict';
import { countStyleOccurrences, clearStyleDirectFormatting } from '../extensions/style-editor/style-occurrences.mjs';

function fixture({ type = 1, canEdit = true, locked = false, defaultList = 'List' } = {}) {
  const events = [];
  const makeStyle = type => ({ GetType: () => type });
  const styles = { Style: { Normal: makeStyle(1), Target: makeStyle(type), Other: makeStyle(1) },
    GetStyleIdByName: name => name in styles.Style ? name : null,
    Get: id => styles.Style[id], GetDefaultParagraph: () => 'Normal', Get_Default_ParaList: () => defaultList };
  const paragraphs = [];
  const doc = { CanEdit: () => canEdit, GetStyles: () => styles, GetAllParagraphs: options => {
    assert.deepEqual(options, { All: true, DoNotAddRemoved: true }); return paragraphs;
  }, Document_Is_SelectionLocked: () => locked,
  StartAction: description => events.push(['start', description]), CancelAction: () => events.push(['cancel']),
  FinalizeAction: () => events.push(['end']), Recalculate: () => events.push(['recalc']), UpdateInterface: () => events.push(['interface']) };
  const host = { Asc: { editor: { WordControl: { m_oLogicDocument: doc } } },
    AscWord: { styletype_Paragraph: 1, styletype_Character: 4 },
    AscCommon: { changestype_None: 0, changestype_2_ElementsArray_and_Type: 1, changestype_Paragraph_Properties: 2 },
    AscDFH: { historydescription_Document_ClearFormatting: 3 } };
  const clearedTextPr = (pr, all) => all || pr.HighLight === undefined ? {} : { HighLight: pr.HighLight };
  const run = (name, style) => ({ Pr: { RStyle: style, Bold: true },
    Clear_TextFormatting(...args) { events.push([name, 'clear', ...args]); this.Pr = clearedTextPr(this.Pr, args[1]); },
    Set_RStyle(id) { events.push([name, 'style', id]); this.Pr.RStyle = id; } });
  const paragraph = (name, style, runs = [], mark) => {
    const makePr = value => Object.defineProperty(value, 'Copy', { value(all) {
      events.push([name, 'copy', all]); return makePr({ ...this });
    } });
    const p = { Pr: makePr({ PStyle: style, Ind: 10 }),
      TextPr: { Value: { RStyle: mark, Bold: true },
        SetRStyle(id) { events.push([name, 'mark style', id]); this.Value.RStyle = id; },
        Clear_Style() { events.push([name, 'mark clear']); this.Value = {}; } },
      CheckRunContent(cb) { for (const item of runs) { if (cb(item)) break; } },
      Style_Add(id, ...args) {
        events.push([name, 'style', id, ...args]);
        if (id === defaultList) this.Pr.PStyle = id;
        else this.Pr = makePr({ PStyle: id });
      },
      SetDirectParaPr(pr) { events.push([name, 'direct', pr]); this.Pr = pr; },
      Clear_TextFormatting(...args) { events.push([name, 'clear', ...args]); for (const item of runs) item.Pr = clearedTextPr(item.Pr, args[0]); this.TextPr.Value = clearedTextPr(this.TextPr.Value, args[0]); } };
    paragraphs.push(p);
    return p;
  };
  return { host, doc, events, paragraphs, run, paragraph };
}

test('paragraph occurrences use the style id and include implicit default paragraphs', () => {
  const f = fixture();
  const target = f.paragraph('target', 'Target');
  f.paragraph('other', 'Other');
  f.paragraph('default', 'Normal');
  f.paragraph('implicit', undefined);
  f.paragraph('second target', 'Target');
  f.paragraphs.push(target);
  assert.equal(countStyleOccurrences(f.host, 'Target'), 2);
  assert.equal(countStyleOccurrences(f.host, 'Normal'), 2);
  f.doc.GetStyles().GetStyleIdByName = name => name === 'Display name' ? 'Target' : null;
  assert.equal(countStyleOccurrences(f.host, 'Display name'), 2);
  assert.deepEqual(f.events, []);
});

for (const options of [undefined, { all: false }, { all: true }]) {
  test(`paragraph reset restores numbering and handles character styles and highlight according to the mode (${options === undefined ? 'default' : `all=${options.all}`})`, () => {
    const all = options?.all === true;
    for (const defaultList of ['List', 'Target']) {
      const f = fixture({ defaultList });
      const first = f.run('first', 'Emphasis'), second = f.run('second', 'Strong'), plain = f.run('plain', undefined);
      const p = f.paragraph('numbered', 'Target', [first, second, plain], 'Mark emphasis');
      first.Pr.HighLight = 'yellow';
      p.TextPr.Value.HighLight = 'yellow';
      const next = f.paragraph('next', 'Target');
      const untouchedRun = f.run('untouched', 'Emphasis');
      const untouched = f.paragraph('other', 'Other', [untouchedRun]);
      p.Pr.NumPr = { NumId: 17, Lvl: 2, Copy() { f.events.push(['copy']); return { NumId: this.NumId, Lvl: this.Lvl }; } };
      f.paragraphs.push(p);
      assert.equal(clearStyleDirectFormatting(f.host, 'Target', options), 2);
      assert.deepEqual(p.Pr, { PStyle: 'Target', NumPr: { NumId: 17, Lvl: 2 } });
      assert.deepEqual(next.Pr, { PStyle: 'Target' });
      assert.deepEqual(first.Pr, all ? {} : { HighLight: 'yellow', RStyle: 'Emphasis' });
      assert.deepEqual(second.Pr, all ? {} : { RStyle: 'Strong' });
      assert.deepEqual(plain.Pr, {});
      assert.deepEqual(p.TextPr.Value, all ? {} : { HighLight: 'yellow', RStyle: 'Mark emphasis' });
      assert.deepEqual(untouched.Pr, { PStyle: 'Other', Ind: 10 });
      assert.deepEqual(untouchedRun.Pr, { RStyle: 'Emphasis', Bold: true });
      assert.deepEqual(f.events.filter(event => event[1] === 'style'), [
        ['numbered', 'style', 'Normal'], ['numbered', 'style', 'Target', true],
        ...(!all ? [['first', 'style', 'Emphasis'], ['second', 'style', 'Strong']] : []),
        ['next', 'style', 'Normal'], ['next', 'style', 'Target', true]
      ]);
      assert.deepEqual(f.events.filter(event => ['copy', 'direct'].includes(event[1])), [
        ['numbered', 'copy', true], ['numbered', 'direct', p.Pr]
      ]);
      assert.deepEqual(f.events.filter(event => event[1] === 'clear'), [['numbered', 'clear', all], ['next', 'clear', all]]);
      assert.deepEqual(f.events.filter(event => ['first', 'second', 'plain'].includes(event[0]) && event[1] === 'style'), all ? [] : [['first', 'style', 'Emphasis'], ['second', 'style', 'Strong']]);
      assert.deepEqual(f.events.filter(event => event[1] === 'mark style'), all ? [] : [['numbered', 'mark style', 'Mark emphasis']]);
      assert.deepEqual(f.events.filter(event => ['start', 'cancel', 'recalc', 'interface', 'end'].includes(event[0])), [
        ['start', f.host.AscDFH.historydescription_Document_ClearFormatting], ['recalc'], ['interface'], ['end']
      ]);
      assert.equal(f.events[0][0], 'start');
      assert.equal(f.events.at(-1)[0], 'end');
    }
  });
}

for (const options of [undefined, { all: false }, { all: true }]) {
  test(`numbering restoration copies reset paragraph properties and retains a level-only override (${options === undefined ? 'default' : `all=${options.all}`})`, () => {
    for (const defaultList of ['List', 'Target']) {
      const f = fixture({ defaultList });
      const p = f.paragraph('level only', 'Target');
      const numbering = { NumId: undefined, Lvl: 2 };
      p.Pr.NumPr = { ...numbering, Copy() { f.events.push(['numbering copy']); return { ...numbering }; } };
      const original = p.Pr;
      assert.equal(clearStyleDirectFormatting(f.host, 'Target', options), 1);
      assert.notEqual(p.Pr, original);
      assert.notEqual(p.Pr.NumPr, original.NumPr);
      assert.deepEqual(p.Pr, { PStyle: 'Target', NumPr: numbering });
      assert.deepEqual(f.events.filter(event => event[1] === 'style'), [
        ['level only', 'style', 'Normal'], ['level only', 'style', 'Target', true]
      ]);
      assert.deepEqual(f.events.filter(event => ['copy', 'direct'].includes(event[1])), [
        ['level only', 'copy', true], ['level only', 'direct', p.Pr]
      ]);
    }
  });
}

test('clearing the default paragraph style resets explicit and implicit occurrences', () => {
  const f = fixture();
  const implicit = f.paragraph('implicit', undefined), explicit = f.paragraph('explicit', 'Normal');
  f.paragraph('other', 'Other');
  assert.equal(clearStyleDirectFormatting(f.host, 'Normal'), 2);
  assert.deepEqual(implicit.Pr, { PStyle: 'Normal' });
  assert.deepEqual(explicit.Pr, { PStyle: 'Normal' });
  assert.deepEqual(f.events.filter(event => event[1] === 'style'), [
    ['implicit', 'style', 'Normal'], ['implicit', 'style', 'Normal', true],
    ['explicit', 'style', 'Normal'], ['explicit', 'style', 'Normal', true]
  ]);
});

test('character occurrences count continuous stretches and restart at paragraph boundaries', () => {
  for (const [styles, expected] of [[['Target', 'Target'], 1], [['Target', 'Other', 'Target'], 2], [['Target', undefined, 'Target'], 2]]) {
    const f = fixture({ type: 4 });
    f.paragraph('p', 'Other', styles.map((style, index) => f.run(`run ${index}`, style)));
    assert.equal(countStyleOccurrences(f.host, 'Target'), expected);
    f.paragraph('next', 'Other', [f.run('next run', 'Target')]);
    assert.equal(countStyleOccurrences(f.host, 'Target'), expected + 1);
    assert.deepEqual(f.events, []);
  }
});

for (const options of [undefined, { all: false }, { all: true }]) {
  test(`character reset handles highlight according to the mode and reapplies its style without touching other runs (${options === undefined ? 'default' : `all=${options.all}`})`, () => {
    const all = options?.all === true;
    const f = fixture({ type: 4 });
    const first = f.run('first', 'Target'), adjacent = f.run('adjacent', 'Target');
    const other = f.run('other', 'Other'), last = f.run('last', 'Target'), plain = f.run('plain', undefined);
    const p = f.paragraph('p', 'Other', [first, adjacent, other, last, plain]);
    first.Pr.HighLight = 'yellow';
    assert.equal(clearStyleDirectFormatting(f.host, 'Target', options), 2);
    assert.deepEqual(first.Pr, all ? { RStyle: 'Target' } : { HighLight: 'yellow', RStyle: 'Target' });
    for (const run of [adjacent, last]) assert.deepEqual(run.Pr, { RStyle: 'Target' });
    assert.deepEqual(other.Pr, { RStyle: 'Other', Bold: true });
    assert.deepEqual(plain.Pr, { RStyle: undefined, Bold: true });
    assert.deepEqual(p.Pr, { PStyle: 'Other', Ind: 10 });
    assert.deepEqual(f.events, [
      ['start', f.host.AscDFH.historydescription_Document_ClearFormatting],
      ['first', 'clear', null, all], ['first', 'style', 'Target'],
      ['adjacent', 'clear', null, all], ['adjacent', 'style', 'Target'],
      ['last', 'clear', null, all], ['last', 'style', 'Target'], ['recalc'], ['interface'], ['end']
    ]);
  });
}

test('permissions, missing styles, unsupported types and zero occurrences create no action', () => {
  for (const [options, name] of [[{ canEdit: false }, 'Target'], [{}, 'missing'], [{ type: 2 }, 'Target'], [{ type: 3 }, 'Target'], [{}, 'Other']]) {
    const f = fixture(options);
    f.paragraph('p', 'Target', [f.run('run', 'Target')]);
    assert.equal(countStyleOccurrences(f.host, name), 0);
    assert.equal(clearStyleDirectFormatting(f.host, name), 0);
    assert.deepEqual(f.events, []);
  }
});

for (const options of [undefined, { all: false }, { all: true }]) {
  test(`character reset clears matching paragraph marks, including mark-only paragraphs, without raising the count (${options === undefined ? 'default' : `all=${options.all}`})`, () => {
    const all = options?.all === true;
    const f = fixture({ type: 4 });
    const p = f.paragraph('run and mark', 'Other', [f.run('run', 'Target')], 'Target');
    const markOnly = f.paragraph('mark only', 'Other', [f.run('other run', 'Other')], 'Target');
    const otherMark = f.paragraph('other mark', 'Other', [f.run('second run', 'Target')], 'Other');
    const unrelated = f.paragraph('unrelated', 'Other', [], 'Other');
    const locks = [];
    f.doc.Document_Is_SelectionLocked = (...args) => { locks.push(args); return false; };
    assert.equal(countStyleOccurrences(f.host, 'Target'), 2);
    assert.equal(clearStyleDirectFormatting(f.host, 'Target', options), 2);
    assert.deepEqual(locks, [[f.host.AscCommon.changestype_None, {
      Type: f.host.AscCommon.changestype_2_ElementsArray_and_Type, Elements: [p, markOnly, otherMark], CheckType: f.host.AscCommon.changestype_Paragraph_Properties
    }]]);
    assert.deepEqual(p.TextPr.Value, { RStyle: 'Target' });
    assert.deepEqual(markOnly.TextPr.Value, { RStyle: 'Target' });
    assert.deepEqual(otherMark.TextPr.Value, { RStyle: 'Other', Bold: true });
    assert.deepEqual(unrelated.TextPr.Value, { RStyle: 'Other', Bold: true });
    assert.deepEqual(f.events, [
      ['start', f.host.AscDFH.historydescription_Document_ClearFormatting],
      ['run', 'clear', null, all], ['run', 'style', 'Target'],
      ['second run', 'clear', null, all], ['second run', 'style', 'Target'],
      ['run and mark', 'mark clear'], ['run and mark', 'mark style', 'Target'],
      ['mark only', 'mark clear'], ['mark only', 'mark style', 'Target'], ['recalc'], ['interface'], ['end']
    ]);
  });
}

test('a character style on paragraph marks alone has zero occurrences and creates no action', () => {
  const f = fixture({ type: 4 });
  const p = f.paragraph('mark only', 'Other', [], 'Target');
  assert.equal(countStyleOccurrences(f.host, 'Target'), 0);
  assert.equal(clearStyleDirectFormatting(f.host, 'Target'), 0);
  assert.deepEqual(p.TextPr.Value, { RStyle: 'Target', Bold: true });
  assert.deepEqual(f.events, []);
});

test('locked occurrences create no action for paragraph or character styles', () => {
  for (const type of [1, 4]) {
    const f = fixture({ type, locked: true });
    const p = f.paragraph('p', 'Target', [f.run('run', 'Target')]);
    const other = f.paragraph('other', 'Other');
    const locks = [];
    f.doc.Document_Is_SelectionLocked = (...args) => { locks.push(args); return true; };
    assert.equal(countStyleOccurrences(f.host, 'Target'), 1);
    assert.equal(clearStyleDirectFormatting(f.host, 'Target'), 0);
    assert.deepEqual(locks, [[f.host.AscCommon.changestype_None, {
      Type: f.host.AscCommon.changestype_2_ElementsArray_and_Type, Elements: [p], CheckType: f.host.AscCommon.changestype_Paragraph_Properties
    }]]);
    assert.deepEqual(other.Pr, { PStyle: 'Other', Ind: 10 });
    assert.deepEqual(f.events, []);
  }
});

test('a reset exception cancels then finalizes the single action and rethrows the same error', () => {
  for (const type of [1, 4]) {
    const f = fixture({ type });
    const run = f.run('run', 'Target'), p = f.paragraph('p', 'Target', [run]);
    const failure = Error('injected');
    (type === 1 ? p : run).Clear_TextFormatting = () => { throw failure; };
    assert.throws(() => clearStyleDirectFormatting(f.host, 'Target'), error => error === failure);
    assert.deepEqual(f.events, [
      ['start', f.host.AscDFH.historydescription_Document_ClearFormatting],
      ...(type === 1 ? [['p', 'style', 'Normal'], ['p', 'style', 'Target', true]] : []), ['cancel'], ['end']
    ]);
  }
});
