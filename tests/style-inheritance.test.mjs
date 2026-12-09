import './style-i18n-fixture.mjs';
import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/common/FontFeatures.js');
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from './style-i18n-fixture.mjs';

const commandSource = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
async function nativeTextModel() {
  const source = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Styles.js', import.meta.url), 'utf8');
  const namespace = () => new Proxy(function () {}, { get(target, key) { return key in target ? target[key] : namespace(); } });
  const c = { Asc: { LigaturesType: { None: 0 } }, AscCommon: namespace(), AscWord: {}, AscFormat: namespace(), AscFonts: {}, CheckUndefinedToNull: (convert, value) => convert && value === undefined ? null : value, highlight_None: -1 };
  c.window = c;
  vm.createContext(c);
  vm.runInContext(await readFile(new URL('../validation/sources/sdkjs/common/FontFeatures.js', import.meta.url), 'utf8'), c);
  vm.runInContext(source.slice(source.indexOf('function IsEqualStyleObjects('), source.indexOf('function IsEqualNullableFloatNumbers(')), c);
  vm.runInContext(source.slice(source.indexOf('function CRFonts()'), source.indexOf('function CParaTab(')), c);
  return c;
}

function readFixture(raw = {}, parentRaw = {}) {
  const prop = data => new Proxy({}, { get: (_, name) => name === 'ToJSON' ? () => JSON.stringify(data) : name === 'GetFontFamily' ? () => data.rFonts?.ascii : name === 'GetFontSize' ? () => data.sz : name === 'GetBold' ? () => data.b : name === 'GetItalic' ? () => data.i : name === 'GetHighlight' ? () => data.highlight : name === 'GetLanguage' ? () => data.lang?.val : () => undefined });
  const style = (name, id, rPr, base) => ({ GetName: () => name, GetType: () => 'run', ToJSON: () => JSON.stringify({ styleId: id, basedOn: base, rPr }), GetTextPr: () => prop(rPr), GetParaPr: () => prop({}) });
  const base = style('Base', 'base', parentRaw), child = style('Destaque', 'child', raw, 'base');
  return { GetStyle: name => name === 'Destaque' ? child : base, GetAllStyles: () => [base, child], GetDefaultTextPr: () => prop({ sz: 22, b: false }), GetDefaultParaPr: () => prop({}) };
}

test('read metadata distinguishes absence, explicit false/zero/none, and the actual base origin', () => {
  const document = readFixture({ i: false, spacing: 0, highlight: 'none' }, { b: true, sz: 30 });
  const result = JSON.parse(vm.runInNewContext(`${commandSource}\nreadStyle(api, scope)`, { api: { GetDocument: () => document }, scope: { styleName: 'Destaque' } }));
  assert.equal(result.propertySources.fontSize.kind, 'base');
  assert.equal(result.propertySources.fontSize.name, 'Base');
  assert.equal(result.propertySources.fontFamily.kind, 'paragraph');
  assert.equal(result.propertySources.italic.kind, 'self');
  assert.equal(result.ownValues.italic, false);
  assert.equal(result.ownValues.tracking, 0);
  assert.equal(result.ownValues.highlight, 'none');
  assert.equal('fontSize' in result.ownValues, false);
  assert.equal(result.inheritedValues.fontSize, 30);
});

test('native reset removes individual own effects while preserving sibling exceptions and hidden typography', { skip }, async () => {
  const { CTextPr } = await nativeTextModel();
  let stored = new CTextPr();
  Object.assign(stored, { Bold: true, Italic: false, Strikeout: true, DStrikeout: false, Caps: true, SmallCaps: false, HighLight: -1, Spacing: 0, FontSizeCS: 17, FontFeatures: 'ss02=1', Ligatures: 15 });
  stored.Lang.Bidi = 1025;
  let writes = 0;
  const style = { GetType: () => 'run', ToJSON: () => '{"styleId":"test"}', GetTextPr: () => ({ TextPr: stored.Copy() }), GetParaPr: () => ({}), SetTextPr: text => { writes++; stored = text.TextPr.Copy(); } };
  const result = vm.runInNewContext(`${commandSource}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: () => style }) }, Asc: { scope: { styleName: 'Test', styleChanges: { bold: null, strike: null, caps: null, highlight: null } } } });
  assert.equal(result.saved, true, result.error);
  assert.equal(writes, 1);
  for (const key of ['Bold', 'Strikeout', 'Caps', 'HighLight']) assert.equal(stored[key], undefined, key);
  assert.equal(stored.DStrikeout, false);
  assert.equal(stored.SmallCaps, false);
  assert.equal(stored.Italic, false);
  assert.equal(stored.Spacing, 0);
  assert.equal(stored.FontSizeCS, 17);
  assert.equal(stored.Lang.Bidi, 1025);
  assert.equal(stored.FontFeatures, 'ss02=1');
  assert.equal(stored.Ligatures, 15);
});

test('reset requires the maintained native capabilities and validates every change before writes', async () => {
  let writes = 0;
  const style = { GetType: () => 'run', ToJSON: () => '{}', GetTextPr: () => ({}), GetParaPr: () => ({}), SetTextPr: () => writes++ };
  for (const changes of [{ bold: null }, { bold: null, fontSize: -1 }, { mystery: null }]) {
    const result = vm.runInNewContext(`${commandSource}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: () => style }) }, Asc: { scope: { styleName: 'Test', styleChanges: changes } } });
    assert.ok(result.error);
    assert.equal(writes, 0);
  }
});

test('draft inheritance reuses context/base values, retains explicit false and zero, and never edits the snapshot', async () => {
  const { characterState, inheritAllCharacters, sourceLabel } = await import('../extensions/style-editor/ui/src/character-inheritance.js');
  const snapshot = { values: { fontSize: 40, bold: true, tracking: 10 }, ownValues: { fontSize: 40 }, inheritedValues: { fontSize: 24, bold: true }, inheritedSources: { fontSize: { kind: 'base', name: 'Base' } }, propertySources: { fontSize: { kind: 'self' } }, paragraphValues: { fontSize: 20 }, catalog: [] };
  const before = JSON.stringify(snapshot);
  const state = characterState(snapshot, { fontSize: null, bold: false, tracking: 0 });
  assert.equal(state.values.fontSize, 24);
  assert.equal(state.values.bold, false);
  assert.equal(state.values.tracking, 0);
  assert.equal(sourceLabel(state.sources.fontSize), 'Herdado de Base');
  assert.equal(characterState(snapshot, { base: null, fontSize: null }).values.fontSize, 20);
  assert.equal(inheritAllCharacters().fontFeatures, null);
  assert.equal(JSON.stringify(snapshot), before);
});

test('automatic font color is an explicit value distinct from inheritance', () => {
  const values = [];
  const style = { GetType: () => 'run', ToJSON: () => '{}', GetTextPr: () => ({ SetColor: value => values.push(value) }), GetParaPr: () => ({}), SetTextPr() {} };
  const api = { GetDocument: () => ({ GetStyle: () => style }), Color: value => ({ automatic: value === 'auto' }) };
  for (const color of ['auto', null]) {
    const result = vm.runInNewContext(`${commandSource}\nwriteStyle()`, { Api: api, Asc: { scope: { styleName: 'Test', styleChanges: { color } } } });
    assert.equal(result.saved, true, result.error);
  }
  assert.deepEqual(values, [{ automatic: true }, null]);
});
