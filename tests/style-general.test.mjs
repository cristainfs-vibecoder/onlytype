import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/apiBuilder.js');
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
function rename(changes, { fail = false } = {}) {
  const calls = [];
  const definition = { styleId: 'stable', rPr: { kern: 24 }, pPr: { keepNext: true } };
  const style = { GetType: () => 'paragraph', GetName: () => 'Teste', ToJSON: () => JSON.stringify(definition), GetTextPr: () => ({ SetBold: value => calls.push(['bold', value]) }), GetParaPr: () => ({}), SetName: value => { calls.push(['name', value]); return !fail; }, SetTextPr: () => calls.push(['text']) };
  const other = { GetName: () => 'Outro', ToJSON: () => '{"styleId":"other"}' };
  const result = runInNewContext(`${source}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: () => style, GetAllStyles: () => [style, other] }) }, Asc: { scope: { styleName: 'Teste', styleDefinition: JSON.stringify(definition), styleChanges: changes } } });
  return { result, calls, definition };
}

test('renames the existing native style without rebuilding its definition', () => {
  const { result, calls, definition } = rename({ name: '  Novo nome  ', bold: true });
  assert.equal(result.saved, true);
  assert.equal(result.name, 'Novo nome');
  assert.deepEqual(calls, [['name', 'Novo nome'], ['bold', true], ['text']]);
  assert.deepEqual(definition, { styleId: 'stable', rPr: { kern: 24 }, pPr: { keepNext: true } });
});

test('rejects invalid names before any formatting or name writes', () => {
  for (const name of ['', '   ', 'OUTRO', 'Nome'.repeat(33)]) {
    const { result, calls } = rename({ bold: true, name });
    assert.ok(result.error, `Accepted invalid name: ${name}`);
    assert.deepEqual(calls, []);
  }
});

test('a refused native rename does not apply the pending formatting', () => {
  const { result, calls } = rename({ name: 'Novo nome', bold: true }, { fail: true });
  assert.ok(result.error);
  assert.deepEqual(calls, [['name', 'Novo nome']]);
});

test('an unrelated invalid property is rejected before the name is changed', () => {
  const { result, calls } = rename({ name: 'Novo nome', fontSize: -1 });
  assert.ok(result.error);
  assert.deepEqual(calls, []);
});

function createFixture() {
  const calls = [];
  const text = () => ({ Parent: null, TextPr: { Copy() { return this; }, Apply() {} }, SetBold(value) { this.bold = value; } });
  const para = () => ({ Parent: null, ParaPr: {}, SetNumPr(num) { this.ParaPr.NumPr = { NumId: num.Num.GetId() }; return true; } });
  const original = { GetName: () => 'Original', GetType: () => 'paragraph', ToJSON: () => '{"styleId":"original","rPr":{"b":true}}', GetTextPr: () => text(), GetParaPr: () => para() };
  const styles = [original];
  const document = {
    Document: { GetNumbering() {} }, GetAllStyles: () => styles,
    GetStyle: name => styles.find(item => item.GetName() === name),
    CreateStyle(name, type) { calls.push(['create', name, type]); const style = { Style: { qFormat: true, uiPriority: 1, Get_Id: () => 'new', Set_BasedOn() {}, SetQFormat(value) { this.qFormat = value; }, SetUiPriority(value) { this.uiPriority = value; } }, GetName: () => name, GetType: () => type, ToJSON: () => '{"styleId":"new"}', GetTextPr: text, GetParaPr: para, SetTextPr: () => calls.push(['text']), SetParaPr: () => calls.push(['paragraph']), SetBasedOn: () => true }; styles.push(style); return style; },
    CreateNumbering() { calls.push(['numbering']); return { Num: { GetId: () => 'num', GetAbstractNum: () => ({ SetStyleLink: id => calls.push(['link', id]) }) } }; },
  };
  const api = { GetDocument: () => document, CreateTextPr: text, CreateParaPr: para };
  const run = (creation, preflight = false) => runInNewContext(`${source}\ncreateStyle(${preflight ? 'nativeApi, { styleCreate: creation }' : ''})`, { Api: api, nativeApi: api, Asc: { scope: { styleCreate: creation } }, creation });
  return { calls, styles, original, run, document };
}

test('type copies keep compatible native paragraph fields while leaving the original list binding with its owner', () => {
  for (const [from, to] of [['paragraph', 'table'], ['table', 'paragraph'], ['numbering', 'paragraph']]) {
    const f = createFixture(), original = { Bidi: true, KeepNext: false, Spacing: { BeforeLines: 123 }, NumPr: { NumId: 'existing-list', Lvl: 2 }, Tabs: { Tabs: [{ Pos: 25.4, Leader: 0, Value: 8 }] }, importedField: { preserved: true } };
    f.original.GetType = () => from;
    f.original.GetParaPr = () => ({ Parent: f.original, ParaPr: structuredClone(original) });
    let copied;
    const create = f.document.CreateStyle;
    f.document.CreateStyle = (...args) => { const style = create(...args); style.SetParaPr = paragraph => { copied = structuredClone(paragraph.ParaPr); }; return style; };
    const result = f.run({ name: 'Cópia', type: to, sourceId: 'original', sourceDefinition: f.original.ToJSON(), changes: {} });
    assert.equal(result.created, true, result.error);
    assert.ok(copied, 'Compatible ParaPr was discarded');
    assert.equal(copied.Bidi, true); assert.equal(copied.KeepNext, false); assert.equal(copied.Spacing.BeforeLines, 123); assert.equal(copied.Tabs.Tabs[0].Leader, 0); assert.deepEqual(copied.importedField, { preserved: true });
    assert.equal(copied.NumPr, undefined); assert.deepEqual(original.NumPr, { NumId: 'existing-list', Lvl: 2 });
  }
});

test('a character type copy never transfers paragraph properties or a paragraph numbering binding', () => {
  const f = createFixture(); let copied = false;
  f.original.GetParaPr = () => ({ ParaPr: { Bidi: true, NumPr: { NumId: 'original-list', Lvl: 1 } } });
  const create = f.document.CreateStyle;
  f.document.CreateStyle = (...args) => { const style = create(...args); style.SetParaPr = () => { copied = true; }; return style; };
  assert.equal(f.run({ name: 'Destaque', type: 'character', sourceId: 'original', sourceDefinition: f.original.ToJSON(), changes: {} }).created, true);
  assert.equal(copied, false);
});

test('a paragraph copy retains the native contextual indent rule only for another paragraph', () => {
  for (const type of ['paragraph', 'table', 'character']) {
    const f = createFixture();
    f.original.Style = { Get_Id: () => 'original', NoIndentAfter: true };
    f.original.GetNoIndentAfter = () => true;
    f.original.SetNoIndentAfter = () => true;
    const create = f.document.CreateStyle;
    f.document.CreateStyle = (...args) => { const style = create(...args); style.SetNoIndentAfter = value => { f.calls.push(['rule', value]); return true; }; return style; };
    assert.equal(f.run({ name: 'Cópia', type, sourceId: 'original', sourceDefinition: f.original.ToJSON(), changes: {} }).created, true);
    assert.deepEqual(f.calls.filter(([key]) => key === 'rule'), type === 'paragraph' ? [['rule', true]] : []);
  }
});

test('creates the four real native types and preflight never creates a style or list', () => {
  for (const [type, native] of [['character', 'run'], ['paragraph', 'paragraph'], ['table', 'table'], ['numbering', 'numbering']]) {
    const f = createFixture();
    const creation = { name: 'Novo', type, changes: {} };
    assert.equal(f.run(creation, true).validated, true);
    assert.deepEqual(f.calls, []);
    const result = f.run(creation);
    assert.equal(result.created, true, result.error);
    assert.equal(result.type, type);
    assert.deepEqual(f.calls[0], ['create', 'Novo', native]);
    assert.equal(f.styles.length, 2);
    assert.equal(f.styles[1].Style.qFormat, undefined); assert.equal(f.styles[1].Style.uiPriority, undefined);
    if (type === 'numbering') assert.ok(f.calls.some(call => call[0] === 'link' && call[1] === 'new'));
  }
});

test('changing type creates another style while keeping the source identity and definition', () => {
  const f = createFixture();
  const before = f.original.ToJSON();
  const result = f.run({ name: 'Destaque', type: 'character', sourceId: 'original', sourceDefinition: before, changes: { bold: false } });
  assert.equal(result.created, true, result.error);
  assert.equal(f.styles[0], f.original);
  assert.equal(f.original.ToJSON(), before);
  assert.equal(f.original.GetType(), 'paragraph');
  assert.ok(f.calls.some(call => call[0] === 'text'));
});

test('creation rejects duplicate names across types, stale sources, invalid bases and changes before creation', () => {
  for (const creation of [
    { name: 'ORIGINAL', type: 'character' },
    { name: 'Novo', type: 'unknown' },
    { name: 'Novo', type: 'character', sourceId: 'original', sourceDefinition: '{}' },
    { name: 'Novo', type: 'character', base: 'Original' },
    { name: 'Novo', type: 'character', changes: { fontSize: -1 } },
  ]) {
    const f = createFixture();
    assert.ok(f.run(creation).error);
    assert.deepEqual(f.calls, []);
  }
});

test('the maintained native catalog includes styles with collaboration-prefixed IDs', { skip }, async () => {
  const native = await readFile(new URL('../validation/sources/sdkjs/word/apiBuilder.js', import.meta.url), 'utf8');
  const start = native.indexOf('ApiDocument.prototype.GetAllStyles = function()');
  const end = native.indexOf('\n\t};', start) + 5;
  const styles = [];
  styles[5] = { name: 'Importado' };
  styles['1_2'] = { name: 'Criado em coedicao' };
  const result = runInNewContext(`function ApiDocument() { this.Document = doc; } function ApiStyle(style) { this.name = style.name; }\n${native.slice(start, end)}\nnew ApiDocument().GetAllStyles()`, { doc: { Get_Styles: () => ({ Style: styles }) } });
  assert.deepEqual(Array.from(result, s => s.name), ['Importado', 'Criado em coedicao']);
});
