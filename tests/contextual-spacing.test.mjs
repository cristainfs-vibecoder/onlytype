import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Paragraph.js');
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
async function fixture() {
  const styles = new Map([['normal', { NoSpacingAfter: undefined }], ['heading', { NoSpacingAfter: true }], ['child', { BasedOn: 'heading' }]]);
  const properties = new Map();
  const doc = { GetStyles: () => ({ Get: id => styles.get(id), Style: Object.fromEntries(styles), Get_Default_Paragraph: () => 'normal' }), CustomProperties: {
    getAllProperties: () => [...properties].map(([name, value]) => ({ asc_getName: () => name, asc_getValue: () => value })),
    AddProperty: (name, type, value) => properties.set(name, value),
  } };
  for (const [id, style] of styles) Object.assign(style, { Get_Id: () => id, Get_Type: () => 1, Set_NoSpacingAfter(value) { this.NoSpacingAfter = value; } });
  const parent = { IsBlockLevelSdtContent: () => false };
  class Paragraph {
    constructor(style, before = 18, after = 6) {
      this.Parent = parent; this.style = style; this.bFromDocument = true;
      this.raw = { Ind: { FirstLine: 12 }, Brd: {}, Spacing: { Before: before, After: after,
        CalculateBefore() { return this.BeforeAutoSpacing ? 14 : this.BeforeLines ? this.BeforeLines * 12 / 100 : this.Before; },
        CalculateAfter() { return this.AfterAutoSpacing ? 14 : this.AfterLines ? this.AfterLines * 12 / 100 : this.After; } } };
    }
    GetLogicDocument() { return doc; }
    Get_CompiledPr2(copy) { return { ParaPr: copy === false ? this.raw : { ...this.raw, Brd: {}, Ind: { ...this.raw.Ind }, Spacing: { ...this.raw.Spacing } } }; }
    Style_Get() { return this.style; }
    GetNumPr() {}
    Get_FramePr() { return this.frame; }
    Get_SectionPr() {}
    GetType() { return 1; }
    IsParagraph() { return true; }
    IsBlockLevelSdt() { return false; }
    IsTableCellContent(returnCell) { return returnCell ? this.cell || null : Boolean(this.cell); }
    GetPrevDocumentElement() { return this.previous || null; }
    GetNextDocumentElement() { return this.next || null; }
    GetPrevParagraph() { return this.previous?.IsParagraph() ? this.previous : null; }
    GetNextParagraph() { return this.next?.IsParagraph() ? this.next : null; }
    private_CompareBorderSettings() { return false; }
  }
  const context = { Paragraph, type_Paragraph: 1, type_Table: 2, AscWord: { Paragraph, ContextualFirstLine: { project() {} } }, AscCommon: { History: { TurnOff() {}, TurnOn() {} }, c_oVariantTypes: { vtLpwstr: 31 } } };
  context.window = context;
  vm.createContext(context);
  const extension = await readFile(new URL('extensions/contextual-indent/spacing.js', root), 'utf8').catch(error => { if (error.code === 'ENOENT') return ''; throw error; });
  vm.runInContext(extension, context);
  const source = await readFile(new URL('validation/sources/sdkjs/word/Editor/Paragraph.js', root), 'utf8');
  vm.runInContext(source.slice(source.indexOf('Paragraph.prototype.Get_CompiledPr = function()'), source.indexOf('Paragraph.prototype.getCompiledPr = function()')), context);
  const pair = (style = 'heading', before = 18, after = 6) => {
    const first = new Paragraph(style, 24, after), next = new Paragraph('normal', before, 8);
    first.next = next; next.previous = first;
    return [first, next];
  };
  return { Paragraph, styles, properties, doc, pair, engine: context.AscWord.ContextualParagraphSpacing };
}

test('a marked style suppresses both sides of the next boundary without changing raw formatting', { skip }, async () => {
  const f = await fixture();
  for (const mode of ['points', 'lines', 'auto']) {
    const [first, next] = f.pair();
    if (mode === 'lines') { first.raw.Spacing.AfterLines = 250; next.raw.Spacing.BeforeLines = 300; }
    if (mode === 'auto') { first.raw.Spacing.AfterAutoSpacing = true; next.raw.Spacing.BeforeAutoSpacing = true; }
    const before = JSON.stringify([first.raw, next.raw]);
    assert.equal(first.Get_CompiledPr().ParaPr.Spacing.After, 0, mode);
    assert.equal(next.Get_CompiledPr().ParaPr.Spacing.Before, 0, mode);
    assert.equal(first.Get_CompiledPr().ParaPr.Spacing.Before, 24);
    assert.equal(next.Get_CompiledPr().ParaPr.Spacing.After, 8);
    assert.equal(JSON.stringify([first.raw, next.raw]), before);
  }
});

test('unmarked styles retain native max spacing and explicit false overrides inherited suppression', { skip }, async () => {
  const f = await fixture();
  const [first, next] = f.pair('child');
  assert.equal(first.Get_CompiledPr().ParaPr.Spacing.After, 0);
  assert.equal(next.Get_CompiledPr().ParaPr.Spacing.Before, 0);
  f.styles.get('child').NoSpacingAfter = false;
  assert.equal(first.Get_CompiledPr().ParaPr.Spacing.After, 6);
  assert.equal(next.Get_CompiledPr().ParaPr.Spacing.Before, 12);
  f.styles.get('child').NoSpacingAfter = undefined;
  assert.equal(next.Get_CompiledPr().ParaPr.Spacing.Before, 0);
});

test('inserting an unmarked paragraph restores the following boundary and removing it restores suppression', { skip }, async () => {
  const f = await fixture(), [first, next] = f.pair();
  const middle = new f.Paragraph('normal', 18, 4);
  first.next = middle; middle.previous = first; middle.next = next; next.previous = middle;
  assert.equal(middle.Get_CompiledPr().ParaPr.Spacing.Before, 0);
  assert.equal(next.Get_CompiledPr().ParaPr.Spacing.Before, 14);
  first.next = next; next.previous = first;
  assert.equal(next.Get_CompiledPr().ParaPr.Spacing.Before, 0);
});

test('versioned DOCX metadata remaps identities and retains explicit false and inheritance', { skip }, async () => {
  const f = await fixture();
  assert.ok(f.engine, 'spacing extension available');
  f.styles.get('normal').NoSpacingAfter = false;
  f.engine.prepare(f.doc);
  const payload = JSON.parse(f.properties.get(f.engine.name));
  assert.deepEqual(payload, { version: 1, styles: [{ id: 'heading', value: true }, { id: 'normal', value: false }] });
  for (const style of f.styles.values()) style.NoSpacingAfter = true;
  f.properties.set(f.engine.name, JSON.stringify({ version: 1, styles: [{ id: 'foreignHeading', value: true }, { id: 'foreignNormal', value: false }] }));
  f.engine.restore(f.doc, { foreignHeading: { style: f.styles.get('heading') }, foreignNormal: { style: f.styles.get('normal') }, foreignChild: { style: f.styles.get('child') } });
  assert.equal(f.styles.get('heading').NoSpacingAfter, true);
  assert.equal(f.styles.get('normal').NoSpacingAfter, false);
  assert.equal(f.styles.get('child').NoSpacingAfter, undefined);
});

test('old or malformed metadata never enables rules and cycles terminate safely', { skip }, async () => {
  const f = await fixture();
  f.styles.get('heading').NoSpacingAfter = undefined;
  for (const raw of [null, '{', '{"version":2,"styles":[]}', '{"version":1,"styles":[{"id":"heading","value":"true"}]}']) {
    if (raw !== null) f.properties.set(f.engine.name, raw);
    f.engine.restore(f.doc, { heading: { style: f.styles.get('heading') } });
    assert.equal(f.engine.enabled(f.doc, 'heading'), false);
  }
  f.styles.get('normal').BasedOn = 'child';
  f.styles.get('heading').BasedOn = 'normal';
  assert.equal(f.engine.enabled(f.doc, 'child'), false);
  assert.throws(() => f.engine.set(f.doc, 'missing', true), /Invalid/);
  assert.throws(() => f.engine.set(f.doc, 'heading', 'true'), /Invalid/);
});

test('suppression does not cross a table or extend into the preceding boundary', { skip }, async () => {
  const f = await fixture(), [first, next] = f.pair();
  next.previous = { GetType: () => 2, IsParagraph: () => false, IsBlockLevelSdt: () => false };
  assert.equal(next.Get_CompiledPr().ParaPr.Spacing.Before, 18);
  assert.equal(first.Get_CompiledPr().ParaPr.Spacing.Before, 24);
});

test('the native same-style cell lookup cannot leak suppression across table cells', { skip }, async () => {
  const f = await fixture(), [first, next] = f.pair();
  next.previous = null;
  next.cell = { GetLastElementInPrevCell: () => first, GetFirstElementInNextCell: () => null };
  next.raw.ContextualSpacing = true;
  assert.equal(next.Get_CompiledPr().ParaPr.Spacing.Before, 18);
});

test('a marked frame cannot suppress spacing in the surrounding text flow', { skip }, async () => {
  const f = await fixture(), [first, next] = f.pair();
  first.frame = { Compare: frame => frame === first.frame };
  assert.equal(next.Get_CompiledPr().ParaPr.Spacing.Before, 18);
  next.frame = first.frame;
  assert.equal(next.Get_CompiledPr().ParaPr.Spacing.Before, 0);
});

test('native content-control unwrapping keeps suppression between adjacent paragraphs in the same flow', { skip }, async () => {
  const f = await fixture(), [first, next] = f.pair();
  next.previous = { IsBlockLevelSdt: () => true, IsParagraph: () => false, GetLastElement: () => first };
  assert.equal(next.Get_CompiledPr().ParaPr.Spacing.Before, 0);
});

test('the document default style can suppress spacing and consecutive marked paragraphs stay independent', { skip }, async () => {
  const f = await fixture();
  f.styles.get('normal').NoSpacingAfter = true;
  const [first, next] = f.pair(undefined);
  first.style = undefined;
  assert.equal(first.Get_CompiledPr().ParaPr.Spacing.After, 0);
  assert.equal(next.Get_CompiledPr().ParaPr.Spacing.Before, 0);
  assert.equal(next.Get_CompiledPr().ParaPr.Spacing.After, 0);
});
