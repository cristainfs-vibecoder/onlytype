import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { mergePropertyDraft } from '../extensions/style-editor/ui/src/numbering-draft-state.js';
import { paintPropertyState } from '../extensions/style-editor/ui/src/paint-state.js';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/word/Editor/Styles/para-spacing.js', 'extensions/style-editor/ui/node_modules');
describe('style-native-paint', { skip }, async () => {
const requireUI = createRequire(new URL('../extensions/style-editor/ui/package.json', import.meta.url));
const compiled = await requireUI('esbuild').build({ entryPoints: [new URL('../extensions/style-editor/ui/src/ShadingPanel.jsx', import.meta.url).pathname], bundle: true, packages: 'external', platform: 'node', format: 'cjs', jsx: 'automatic', write: false, define: { 'import.meta.env.DEV': 'false' } });
const componentModule = { exports: {} };
vm.runInNewContext(compiled.outputFiles[0].text, { require: requireUI, module: componentModule, exports: componentModule.exports });
const { ShadingPanel } = componentModule.exports;
function shadingCheckbox(element) {
  if (!element?.props) return;
  if (element?.props?.['aria-label'] === 'Sem fundo') return element;
  for (const child of [element?.props?.children].flat()) {
    const found = shadingCheckbox(child);
    if (found) return found;
  }
}

const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
const styles = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Styles.js', import.meta.url), 'utf8');
const spacing = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Styles/para-spacing.js', import.meta.url), 'utf8');
const roles = { accent1: 0, accent2: 1, accent3: 2, accent4: 3, accent5: 4, accent6: 5, bg1: 6, bg2: 7, dk1: 8, dk2: 9, folHlink: 10, hlink: 11, lt1: 12, lt2: 13, tx1: 15, tx2: 16 };
const namespace = () => new Proxy(function () {}, { get: (target, key) => key in target ? target[key] : namespace() });
function fixture({ linked = false, inherited = false, wordMods = false } = {}) {
  const c = { Asc: { LigaturesType: { None: 0 }, c_oAscShd: { Nil: 1, Clear: 0 } }, AscCommon: namespace(), AscWord: {}, AscFormat: namespace(), AscFonts: {} };
  c.window = c; vm.createContext(c);
  vm.runInContext(styles.slice(styles.indexOf('function CDocumentColor('), styles.indexOf('function CParaTab(')), c);
  vm.runInContext(spacing, c);
  vm.runInContext(styles.slice(styles.indexOf('function CParaTab('), styles.indexOf('CParaPr.prototype.InitDefault =')), c);
  const fill = (role, mods = []) => ({ fill: { color: { color: { id: roles[role] }, Mods: { Mods: mods } } }, check() {}, getRGBAColor: () => ({ R: 79, G: 129, B: 189 }), createDuplicate() { return fill(Object.keys(roles).find(role => roles[role] === this.fill.color.color.id), this.fill.color.Mods.Mods.map(x => ({ ...x }))); } });
  const mods = [...(wordMods ? [{ name: 'wordTint', val: 191 }] : [{ name: 'lumMod', val: 75000 }, { name: 'lumOff', val: 25000 }]), { name: 'satMod', val: 80000 }];
  let text = new c.CTextPr(), paragraph = new c.CParaPr(), writes = 0;
  const inheritedText = new c.CTextPr(), inheritedParagraph = new c.CParaPr();
  const paint = inherited ? inheritedText : text;
  paint.Unifill = fill('accent1', mods); paint.FontSizeCS = 17;
  const shd = new c.CDocumentShd(); shd.Value = 32; shd.Fill = new c.CDocumentColor(240, 230, 220); shd.Color = new c.CDocumentColor(10, 20, 30); shd.ThemeFill = fill('accent2', mods);
  (inherited ? inheritedParagraph : paragraph).Shd = shd;
  const wrapper = target => new Proxy({ ...target, ToJSON: () => '{}' }, { get: (target, key) => key in target ? target[key] : () => undefined });
  const wrap = native => wrapper({ TextPr: native, SetColor(color) { this.TextPr.Color = color.role ? undefined : new c.CDocumentColor(...color.rgb, color.auto); this.TextPr.Unifill = color.role ? fill(color.role, color.tint > 0 ? [{ name: 'lumMod', val: Math.round((1-color.tint)*100000) }, { name: 'lumOff', val: Math.round(color.tint*100000) }] : color.tint < 0 ? [{ name: 'lumMod', val: Math.round((1+color.tint)*100000) }] : []) : undefined; }, SetShd() { this.TextPr.Shd = new c.CDocumentShd(); this.TextPr.Shd.Value = 0; } });
  const style = { GetName: () => 'Test', GetType: () => 'paragraph', ToJSON: () => JSON.stringify({ styleId: 'test', ...(linked ? { link: 'pair' } : {}) }), GetTextPr: () => wrap(text.Copy()), GetEffectiveTextPr: () => wrap(inherited ? inheritedText.Copy() : text.Copy()), GetParaPr: () => wrapper({ ParaPr: paragraph.Copy() }), SetTextPr: value => { text = value.TextPr.Copy(); writes++; }, SetParaPr: value => { paragraph = value.ParaPr.Copy(); writes++; }, Style: { Get_Id: () => 'test', Get_Type: () => 1 } };
  const api = { GetDocument: () => ({ GetStyle: () => style, GetAllStyles: () => [style], GetDefaultTextPr: () => wrap(new c.CTextPr()), GetDefaultParaPr: () => wrapper({ ParaPr: new c.CParaPr() }), Document: { Get_Theme: () => ({}), Get_ColorMap: () => ({}), GetStyles: () => ({ Get_Pr: () => ({ ParaPr: inherited ? inheritedParagraph.Copy() : paragraph.Copy() }) }) } }), CreateTextPr: () => wrap(new c.CTextPr()), ThemeColor: (role, tint = 0) => ({ role, tint }), Color: (...args) => ({ rgb: args[0] === 'auto' ? [0, 0, 0] : args, auto: args[0] === 'auto' }) };
  const run = (changes, preflight = false) => vm.runInNewContext(source + (preflight ? '\nwriteStyle(Api,Asc.scope)' : '\nwriteStyle()'), { Api: api, Asc: { scope: { styleName: 'Test', styleChanges: changes } } });
  return { run, api, c, wrap, wrapper, fill, read: () => JSON.parse(vm.runInNewContext(source + '\nreadStyle(Api,scope)', { Api: api, scope: { styleName: 'Test' } })), get text() { return text; }, get paragraph() { return paragraph; }, get writes() { return writes; } };
}

function baseFixture(type = 'paragraph') {
  const f = fixture(), { c, api, wrap, wrapper, fill } = f;
  const compileStart = styles.indexOf('    Get_Pr : function(');
  const compile = styles.slice(compileStart, styles.indexOf('    Get_Next : function(', compileStart)).trim().replace(/^Get_Pr\s*:\s*/, '').replace(/,\s*$/, '');
  const inherit = styles.slice(styles.indexOf('    Internal_Get_Pr : function('), styles.indexOf('    Document_Get_AllFontNames : function')).trim().replace(/^Internal_Get_Pr\s*:\s*/, '').replace(/,\s*$/, '');
  Object.assign(c, { styletype_Paragraph: 1, styletype_Character: 2, styletype_Table: 3, styletype_Numbering: 4, g_dKoef_pt_to_mm: 25.4 / 72, private_GetWordLogicDocument: () => null });
  Object.assign(c.AscWord, { styletype_Paragraph: 1, styletype_Character: 2, styletype_Table: 3, styletype_Numbering: 4 });
  const native = (id, type, text = new c.CTextPr(), paragraph = new c.CParaPr()) => ({ Id: id, Type: type, TextPr: text, ParaPr: paragraph, Get_Id() { return this.Id; }, Get_Type() { return this.Type; }, Set_BasedOn(value) { this.BasedOn = value; } });
  const old = native('old', type === 'paragraph' ? 1 : 2), next = native('next', old.Type), context = native('context', 1);
  next.TextPr.Unifill = fill('accent3', [{ name: 'wordShade', val: 191 }, { name: 'satMod', val: 80000 }]);
  next.ParaPr.Shd = new c.CDocumentShd(); next.ParaPr.Shd.Value = 32; next.ParaPr.Shd.ThemeFill = fill('accent4'); next.ParaPr.Shd.Color = new c.CDocumentColor(10, 20, 30);
  next.ParaPr.Brd.Bottom = new c.CDocumentBorder(); next.ParaPr.Brd.Bottom.Value = 1; next.ParaPr.Brd.Bottom.Size = 2; next.ParaPr.Brd.Bottom.Space = 3;
  context.TextPr.Unifill = fill('accent5');
  let id = 0;
  const registry = { Style: { old, next, context }, Default: { Paragraph: 'context', TextPr: new c.CTextPr(), ParaPr: new c.CParaPr() }, Get(id) { return this.Style[id]; }, Get_Default_Paragraph() { return 'context'; }, Get_Pr: vm.runInContext('(' + compile + ')', c), Internal_Get_Pr: vm.runInContext('(' + inherit + ')', c) };
  const numbers = { Num: {}, GetNum() {} };
  const document = { GetStyles() { return this.Styles; }, GetNumbering() { return this.Numbering; }, Styles: registry, Numbering: numbers, Get_Theme: () => ({}), Get_ColorMap: () => ({}) };
  const wrapped = node => ({ Style: node, GetName: () => node.Id, GetType: () => node.Type === 2 ? 'run' : 'paragraph', ToJSON: () => JSON.stringify({ styleId: node.Id, basedOn: node.BasedOn }), GetTextPr: () => wrap(node.TextPr.Copy()), GetParaPr: () => wrapper({ ParaPr: node.ParaPr.Copy() }), GetEffectiveTextPr: () => wrap(registry.Get_Pr(node.Id,node.Type).TextPr), SetTextPr: p => { node.TextPr = p.TextPr; }, SetParaPr: p => { node.ParaPr = p.ParaPr; }, SetBasedOn(base) { node.BasedOn = base.Style.Id; return true; } });
  const catalog = [wrapped(old), wrapped(next), wrapped(context)];
  const builderDocument = { Document: document, GetStyle: name => catalog.find(s => s.GetName() === name), GetAllStyles: () => catalog, GetCurrentParagraph: () => ({ GetStyle: () => wrapped(context) }), GetDefaultTextPr: () => wrap(registry.Default.TextPr.Copy()), CreateStyle(name,type) { id++; const created = native(name,type === 'run' ? 2 : 1); registry.Style[name] = created; const s = wrapped(created); catalog.push(s); return s; } };
  api.GetDocument = () => builderDocument; api.CreateParaPr = () => wrapper({ ParaPr: new c.CParaPr() });
  const run = scope => vm.runInNewContext(source + '\nwriteStyle(Api,scope)', { Api: api, scope: { ...scope, stylePreview: true }, AscWord: c.AscWord });
  return { run, old, next, context, registry, created: () => id };
}

for (const [changeKey, owner, stateKey] of [['paragraphShading', 'paragraph', 'nativeParagraph'], ['textShading', 'text', 'nativeText']]) {
  test(`unchecking Sem fundo enables native ${owner} shading and retains its colors`, () => {
    const f = fixture();
    if (owner === 'text') f.text.Shd = f.paragraph.Shd.Copy();
    f[owner].Shd.Value = 1;
    const before = f[owner].Shd.Copy();
    let changes;
    const tree = ShadingPanel({ state: f.read()[stateKey], changeKey, onChange: patch => { changes = patch; } });
    shadingCheckbox(tree).props.onChange({ target: { checked: false } });
    const result = f.run(changes);
    assert.equal(result.error, undefined, result.error);
    assert.equal(f[owner].Shd.Value, 0);
    assert.equal(f[owner].Shd.Fill.r, before.Fill.r);
    assert.equal(f[owner].Shd.Color.r, before.Color.r);
    assert.equal(f[owner].Shd.ThemeFill.fill.color.color.id, before.ThemeFill.fill.color.color.id);
    assert.deepEqual(f[owner].Shd.ThemeFill.fill.color.Mods.Mods, before.ThemeFill.fill.color.Mods.Mods);
    changes = mergePropertyDraft(changes, { [changeKey]: { base: { hex: '#abcdef' } } });
    assert.equal(f.run(changes).saved, true, 'color editing still works after enabling');
    assert.equal(f[owner].Shd.Fill.r, 171);
  });
  test(`toggling Sem fundo before Apply preserves the imported ${owner} pattern`, () => {
    const f = fixture();
    if (owner === 'text') f.text.Shd = f.paragraph.Shd.Copy();
    const state = f.read()[stateKey];
    let changes = {};
    const onChange = patch => { changes = mergePropertyDraft(changes, patch); };
    shadingCheckbox(ShadingPanel({ state, changeKey, onChange })).props.onChange({ target: { checked: true } });
    const disabled = f.run(changes, true);
    assert.equal(disabled.error, undefined, disabled.error);
    assert.equal(disabled.validated, true);
    assert.equal(f.writes, 0, 'draft preview does not change the native baseline');
    const preview = paintPropertyState(state, 'Shd', changes[changeKey]);
    shadingCheckbox(ShadingPanel({ state: preview, changeKey, onChange })).props.onChange({ target: { checked: false } });
    const enabled = f.run(changes);
    assert.equal(enabled.error, undefined, enabled.error);
    assert.equal(f[owner].Shd.Value, 32, 'retain the native pattern instead of its approximate 25% density');
    assert.equal(f[owner].Shd.ThemeFill.fill.color.Mods.Mods.length, 3);
  });
}

test('partial paints on a new style use its selected native base without creating or editing either style', () => {
  const f = baseFixture('character');
  const result = f.run({ styleCreate: { name: 'new', type: 'character', base: 'next', changes: { textPaint: { tint: -.5 } } } });
  assert.equal(result.prepared, true, result.error);
  assert.equal(result.text.Unifill.fill.color.color.id, 2);
  assert.deepEqual(Array.from(result.text.Unifill.fill.color.Mods.Mods, m => ({ ...m })), [{ name: 'satMod', val: 80000 }, { name: 'lumMod', val: 50000 }]);
  assert.equal(f.old.TextPr.Unifill, undefined); assert.equal(f.created(), 0);
  assert.equal(f.next.TextPr.Unifill.fill.color.Mods.Mods[0].name, 'wordShade');
});

test('base and partial paragraph paint edits compose independently of the input field order', () => {
  for (const changes of [{ paragraphShading: { density: 50 }, borderChanges: { Bottom: { paint: { hex: '#abcdef' } } }, base: 'next' }, { base: 'next', paragraphShading: { density: 50 }, borderChanges: { Bottom: { paint: { hex: '#abcdef' } } } }]) {
    const f = baseFixture();
    const result = f.run({ styleName: 'old', styleChanges: changes });
    assert.equal(result.prepared, true, result.error);
    assert.equal(result.paragraph.Shd.Value, 17); assert.equal(result.paragraph.Shd.ThemeFill.fill.color.color.id, 3); assert.equal(result.paragraph.Shd.Color.r, 10);
    assert.equal(result.paragraph.Brd.Bottom.Size, 2); assert.equal(result.paragraph.Brd.Bottom.Space, 3); assert.equal(result.paragraph.Brd.Bottom.Color.r, 171);
    assert.equal(f.old.ParaPr.Shd, undefined); assert.equal(f.old.BasedOn, undefined);
  }
});

test('a character style without its own paint uses the current paragraph context for a partial paint edit', () => {
  const f = baseFixture('character');
  const result = f.run({ styleName: 'old', styleChanges: { textPaint: { tint: -.2 } } });
  assert.equal(result.prepared, true, result.error);
  assert.equal(result.text.Unifill.fill.color.color.id, 4);
  assert.equal(f.old.TextPr.Unifill, undefined);
});

test('a changed base never replaces an own paint and an invalid base is rejected before preparing partial values', () => {
  const f = baseFixture('character');
  f.old.TextPr.Unifill = f.context.TextPr.Unifill.createDuplicate();
  const result = f.run({ styleName: 'old', styleChanges: { textPaint: { tint: -.2 }, base: 'next' } });
  assert.equal(result.prepared, true, result.error);
  assert.equal(result.text.Unifill.fill.color.color.id, 4);
  assert.equal(f.old.BasedOn, undefined);
  const invalid = f.run({ styleName: 'old', styleChanges: { textPaint: { tint: -.2 }, base: 'missing' } });
  assert.match(invalid.error, /Estilo base inválido/);
});

test('changing luminosity preserves the theme and every unrelated modifier on a detached native copy', () => {
  const f = fixture();
  const result = f.run({ textPaint: { tint: -.4 } });
  assert.equal(result.saved, true, result.error);
  assert.equal(f.text.Unifill.fill.color.color.id, 0);
  assert.deepEqual(Array.from(f.text.Unifill.fill.color.Mods.Mods, x => ({ ...x })), [{ name: 'satMod', val: 80000 }, { name: 'lumMod', val: 60000 }]);
  assert.equal(f.text.FontSizeCS, 17);
  assert.equal(f.writes, 1);
});
test('choosing a theme role preserves luminosity and unrelated modifiers; RGB and automatic are explicit replacements', () => {
  const f = fixture();
  assert.equal(f.run({ textPaint: { theme: 'accent3' } }).saved, true);
  assert.equal(f.text.Unifill.fill.color.color.id, 2);
  assert.equal(f.text.Unifill.fill.color.Mods.Mods.length, 3);
  assert.equal(f.run({ textPaint: { hex: '#aBc123' } }).saved, true);
  assert.equal(f.text.Unifill, undefined);
  assert.equal(f.text.Color.r, 171);
  assert.equal(f.run({ textPaint: { auto: true } }).saved, true);
  assert.equal(f.text.Color.Auto, true);
  assert.equal(f.run({ textPaint: null }).saved, true);
  assert.equal(f.text.Color, undefined);
  assert.equal(f.text.Unifill, undefined);
});
test('editing one shading color retains the imported pattern, independent other color and modifiers', () => {
  const f = fixture();
  const result = f.run({ paragraphShading: { foreground: { hex: '#112233' } } });
  assert.equal(result.saved, true, result.error);
  assert.equal(f.paragraph.Shd.Value, 32, 'imported thin diagonal pattern is retained');
  assert.equal(f.paragraph.Shd.ThemeFill.fill.color.color.id, 1);
  assert.equal(f.paragraph.Shd.ThemeFill.fill.color.Mods.Mods.length, 3);
  assert.equal(f.paragraph.Shd.Fill.r, 240);
  assert.equal(f.paragraph.Shd.Color.r, 17);
  assert.equal(f.paragraph.Shd.Unifill, undefined);
  assert.equal(f.run({ paragraphShading: { density: 0 } }).saved, true);
  assert.equal(f.paragraph.Shd.Value, 0);
  assert.equal(f.paragraph.Shd.Color.r, 17);
  assert.equal(f.run({ paragraphShading: { none: true } }).saved, true);
  assert.equal(f.paragraph.Shd.Value, 1);
  assert.equal(f.run({ paragraphShading: null }).saved, true);
  assert.equal(f.paragraph.Shd, undefined);
});
test('editing inherited paints clones the effective owner and preserves its unedited fields', () => {
  const f = fixture({ inherited: true });
  assert.equal(f.run({ textPaint: { tint: 0 }, paragraphShading: { foreground: { hex: '#abcdef' } } }).saved, true);
  assert.equal(f.text.Unifill.fill.color.color.id, 0);
  assert.equal(f.text.Unifill.fill.color.Mods.Mods[0].name, 'satMod');
  assert.equal(f.paragraph.Shd.Value, 32);
  assert.equal(f.paragraph.Shd.ThemeFill.fill.color.color.id, 1);
});
test('paint and shading preflight reject malformed deltas and allow linked text without preflight commits', () => {
  for (const change of [{ textPaint: {} }, { textPaint: { tint: 1.01 } }, { textPaint: { theme: 'invented' } }, { textPaint: { hex: '#fff', theme: 'accent1' } }, { paragraphShading: { density: 13 } }, { paragraphShading: { none: true, density: 50 } }, { textShading: { base: null } }]) {
    const f = fixture(); assert.ok(f.run(change).error, JSON.stringify(change)); assert.equal(f.writes, 0);
  }
  const f = fixture(); assert.equal(f.run({ paragraphShading: { density: 50 } }, true).validated, true); assert.equal(f.writes, 0);
  const linked = fixture({ linked: true });
  assert.equal(linked.run({ textShading: { none: true } }, true).validated, true);
  assert.equal(linked.writes, 0);
  assert.equal(linked.run({ textShading: { none: true } }).saved, true);
  assert.equal(linked.writes, 1);
  assert.equal(linked.text.Shd.Value, 1);
  assert.equal(linked.text.FontSizeCS, 17);
});
test('native paint snapshots retain theme references, modifiers, imported pattern and the shading owner', () => {
  const f = fixture();
  const result = f.read();
  assert.equal(result.nativeText.values.Color.theme, 'accent1');
  assert.equal(result.nativeText.values.Color.tint, .25);
  assert.deepEqual(result.nativeText.values.Color.mods[2], { name: 'satMod', val: 80000 });
  assert.equal(result.nativeText.sources.Color.kind, 'self');
  assert.equal(result.nativeParagraph.values.Shd.nativeValue, 32);
  assert.equal(result.nativeParagraph.values.Shd.density, 25);
  assert.equal(result.nativeParagraph.values.Shd.base.theme, 'accent2');
  assert.equal(result.nativeParagraph.values.Shd.foreground.hex, '#0a141e');
  assert.equal(result.nativeParagraph.sources.Shd.kind, 'self');
  assert.equal(f.writes, 0);
});
test('Word tint imports retain byte precision and a new luminosity removes only the prior luminosity representation', () => {
  const f = fixture({ wordMods: true });
  assert.equal(f.read().nativeText.values.Color.tint, 1 - 191 / 255);
  assert.equal(f.run({ textPaint: { tint: 0 } }).saved, true);
  assert.deepEqual(Array.from(f.text.Unifill.fill.color.Mods.Mods, x => ({ ...x })), [{ name: 'satMod', val: 80000 }]);
});

});
