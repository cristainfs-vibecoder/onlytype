import test from 'node:test';
import assert from 'node:assert/strict';
import { mergePaintDelta, mergeShadingDelta, paintValue, shadingValue, paintPropertyState, shadingDensities, shadingSample, resolveNativePaint } from '../extensions/style-editor/ui/src/paint-state.js';

test('successive theme and luminosity choices form one leaf delta without leaking into RGB or automatic', () => {
  assert.deepEqual(mergePaintDelta({ theme: 'accent1' }, { tint: .25 }), { theme: 'accent1', tint: .25 });
  assert.deepEqual(mergePaintDelta({ theme: 'accent1', tint: .25 }, { theme: 'accent2' }), { theme: 'accent2', tint: .25 });
  assert.deepEqual(mergePaintDelta({ theme: 'accent1', tint: .25 }, { hex: '#123456' }), { hex: '#123456' });
  assert.deepEqual(mergePaintDelta({ hex: '#123456' }, { theme: 'accent1' }), { theme: 'accent1' });
  assert.equal(mergePaintDelta({ theme: 'accent1' }, null), null);
});
test('color drafts preserve imported modifiers and delegate their swatch to the native resolver', () => {
  const original = { kind: 'theme', theme: 'accent1', tint: .25, hex: '#123456', mods: [{ name: 'lumMod', val: 75000 }, { name: 'lumOff', val: 25000 }, { name: 'satMod', val: 80000 }] };
  let resolved;
  const result = paintValue(original, { theme: 'accent3', tint: 0 }, value => { resolved = value; return '#654321'; });
  assert.equal(result, resolved);
  assert.equal(result.hex, '#654321');
  assert.deepEqual(result.mods, [{ name: 'satMod', val: 80000 }]);
  assert.equal(original.mods.length, 3);
  assert.equal(original.theme, 'accent1');
});
test('background drafts compose both colors and density while whole-object reset restores its actual owner', () => {
  const first = mergeShadingDelta({ base: { theme: 'bg2' } }, { foreground: { theme: 'accent1' }, density: 50 });
  const delta = mergeShadingDelta(first, { base: { tint: .25 } });
  assert.deepEqual(delta, { base: { theme: 'bg2', tint: .25 }, foreground: { theme: 'accent1' }, density: 50 });
  assert.deepEqual(mergeShadingDelta(delta, { none: true }), { none: true });
  const value = shadingValue({ none: true, density: 50 }, { base: { hex: '#ffffff' } });
  assert.equal(value.none, false); assert.equal(value.density, 0);
  const inherited = { none: false, nativeValue: 32, density: 25 };
  const snapshot = { values: { Shd: { none: true } }, sources: { Shd: { kind: 'self' } }, inherited: { Shd: inherited }, inheritedSources: { Shd: { kind: 'base', name: 'Base' } } };
  const restored = paintPropertyState(snapshot, 'Shd', null);
  assert.equal(restored.values.Shd, inherited); assert.equal(restored.sources.Shd.name, 'Base');
});
test('the 25 density samples use the SDK integer color mix and keep zero separate from no background', () => {
  assert.equal(shadingDensities.length, 25);
  assert.equal(shadingSample({ base: { hex: '#f0e6dc' }, foreground: { hex: '#0a141e' } }, 0), '#f0e6dc');
  assert.equal(shadingSample({ base: { hex: '#f0e6dc' }, foreground: { hex: '#0a141e' } }, 50), '#7d7d7d');
  assert.equal(shadingSample({ base: { hex: '#f0e6dc' }, foreground: { hex: '#0a141e' } }, 100), '#0a141e');
});
test('native swatch calculation accepts the SDK null-modifier representation and adds modifiers through its native method', () => {
  const uniColor = { Mods: null, addColorMod(mod) { (this.Mods ||= { Mods: [] }).Mods.push(mod); } };
  let checked = 0;
  const host = { AscBuilder: { Word: { Api: { ThemeColor: () => ({}), GetDocument: () => ({ Document: { Get_Theme: () => ({}), Get_ColorMap: () => ({}) } }), CreateTextPr: () => ({ SetColor() {}, TextPr: { Unifill: { fill: { color: uniColor }, check() { checked++; }, getRGBAColor: () => ({ R: 79, G: 129, B: 189 }) } } }) } } }, AscFormat: { CColorMod: class { constructor(name, val) { this.name = name; this.val = val; } } } };
  assert.equal(resolveNativePaint(host, { kind: 'theme', theme: 'accent1', mods: [] }), '#4f81bd');
  assert.equal(uniColor.Mods, null);
  assert.equal(resolveNativePaint(host, { kind: 'theme', theme: 'accent1', mods: [{ name: 'satMod', val: 80000 }] }), '#4f81bd');
  assert.equal(uniColor.Mods.Mods[0].name, 'satMod');
  assert.equal(checked, 2);
});
