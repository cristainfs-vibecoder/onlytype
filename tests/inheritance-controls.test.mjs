import './style-i18n-fixture.mjs';
import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles('extensions/style-editor/ui/node_modules');
import test from 'node:test';
import assert from 'node:assert/strict';
import { inheritanceChoice, inheritedStep } from '../extensions/style-editor/ui/src/inheritance-controls.js';
import { originValueLabel } from '../extensions/style-editor/ui/src/inheritance-presentation.js';
import { groupPropertySource, sourceLabel } from '../extensions/style-editor/ui/src/character-inheritance.js';

test('exclusive effects report their actual property source and explain mixed origins when neither is active', () => {
  const first={kind:'base',name:'Base A'},second={kind:'base',name:'Base B'};
  const properties=[{key:'single',label:'Tachado simples',source:first},{key:'double',label:'Tachado duplo',source:second}];
  assert.equal(groupPropertySource(properties,'single'),first);
  assert.equal(groupPropertySource(properties,'double'),second);
  assert.equal(sourceLabel(groupPropertySource(properties,null)),'Tachado simples: Herdado de Base A; Tachado duplo: Herdado de Base B');
  assert.equal(groupPropertySource(properties.map(p=>({...p,source:first})),null),first);
  assert.equal(sourceLabel({kind:'mixed'}),'Origens distintas');
});

test('inheritance names the real contributing owner and never invents a base', () => {
  assert.equal(inheritanceChoice({ kind: 'base', name: 'Normal' }), '“Normal” (base)');
  assert.equal(inheritanceChoice({ kind: 'document' }), 'Padrão do documento');
  assert.equal(inheritanceChoice({ kind: 'paragraph', name: 'Corpo' }), 'Do parágrafo “Corpo”');
  assert.equal(inheritanceChoice({ kind: 'linked', name: 'Lista' }), 'Do estilo vinculado “Lista”');
});

test('stepping inherited values starts at the effective value; only a direct minimum steps back to inheritance', () => {
  const step = args => inheritedStep({ min: .5, max: 1638, step: .5, canInherit: true, ...args });
  assert.equal(step({ value: 12, inherited: true, direction: 1 }), 12.5);
  assert.equal(step({ value: 12, inherited: true, direction: -1 }), 11.5);
  assert.equal(step({ value: .5, inherited: false, direction: -1 }), null);
  assert.equal(step({ value: .5, inherited: true, direction: -1 }), .5);
  assert.equal(step({ value: .25, inherited: true, direction: -1 }), .25);
  assert.equal(step({ value: 2000, inherited: true, direction: 1 }), 2000);
  assert.equal(inheritedStep({ value: -1584, direction: -1, step: .5, min: -1584, max: 1584, canInherit: true, inherited: false }), null);
  assert.equal(inheritedStep({ value: 0, direction: -1, step: .5, min: -1584, max: 1584, canInherit: true, inherited: false }), -.5);
  assert.equal(inheritedStep({ value: 1, direction: -1, step: 1, min: 1, max: 32767, canInherit: true, inherited: false }), null);
  assert.equal(inheritedStep({ value: 0, direction: -1, step: .5, min: 0, max: 20, canInherit: false, inherited: false }), 0);
});

test('origin value labels format known measures in Portuguese and preserve the scope', () => {
  const property = { presentation: 'character', inheritedSource: { kind: 'paragraph', name: 'Corpo' } };
  assert.equal(originValueLabel(property, 12.5, 'pt'), 'Do parágrafo · 12,5 pt');
  assert.equal(originValueLabel(property, 13, 'pt', true), 'Do parágrafo (13 pt)');
  assert.equal(originValueLabel({ ...property, scopeLabel: 'Latina' }, 12.5, 'pt'), 'Do parágrafo · Latina · 12,5 pt');
  assert.equal(originValueLabel(property, 0, ''), 'Do parágrafo · 0');
});

test('unknown inherited measures show only the origin, never a numeric fallback', () => {
  const property = { presentation: 'character', inheritedSource: { kind: 'paragraph' } };
  for (const value of [undefined, null, NaN, Infinity, -Infinity]) {
    assert.equal(originValueLabel(property, value, 'pt'), 'Do parágrafo');
    assert.equal(originValueLabel(property, value, 'pt', true), 'Do parágrafo');
  }
});

test('marker and level value labels retain their presentation origin', () => {
  assert.equal(originValueLabel({ presentation: 'marker' }, 12.5, 'pt'), 'Do texto · 12,5 pt');
  assert.equal(originValueLabel({ presentation: 'level' }, 13, 'pt', true), 'Padrão do nível (13 pt)');
});


test('origin steppers keep the value, arrows and inheritance trigger in separate flow items', { skip }, async () => {
  const { createRequire } = await import('node:module');
  const { fileURLToPath } = await import('node:url');
  const { runInNewContext } = await import('./style-i18n-fixture.mjs');
  const requireUI = createRequire(new URL('../extensions/style-editor/ui/package.json', import.meta.url));
  const React = requireUI('react'), { renderToStaticMarkup } = requireUI('react-dom/server');
  const compiled = await requireUI('esbuild').build({ stdin: { contents: `
    import { NumericStepper } from './shared/components/ui.jsx';
    import { InheritanceScope } from './shared/components/InheritanceContext.jsx';
    export function Field({ presentation, source, value }) {
      return <InheritanceScope presentation={presentation}><NumericStepper label="Tamanho" value={value} min={.5} step={.5} inheritance={{ source, inheritedSource: { kind: 'paragraph' }, inheritedValue: 13, onInherit() {} }} /></InheritanceScope>;
    }`, loader: 'jsx', resolveDir: fileURLToPath(new URL('../extensions/style-editor/ui/src/', import.meta.url)) }, bundle: true, packages: 'external', platform: 'node', format: 'cjs', jsx: 'automatic', write: false, define: { 'import.meta.env.DEV': 'false' } });
  const module = { exports: {} };
  runInNewContext(compiled.outputFiles[0].text, { require: requireUI, module, exports: module.exports, console, document: { getElementById: () => null } });
  const render = (presentation, value, own = false) => renderToStaticMarkup(React.createElement(module.exports.Field, { presentation, value, source: { kind: own ? 'self' : 'paragraph' } }));
  for (const [presentation, origin] of [['character', 'Do parágrafo'], ['marker', 'Do texto'], ['level', 'Padrão do nível']]) {
    const html = render(presentation, 12.5);
    assert.match(html, /class="sd-origin-field-label"[^>]*tabindex="0"/);
    assert.ok(html.includes(origin + ' · 12,5 pt'));
    assert.match(html, /aria-description="[^"]+ · 12,5 pt"/);
    assert.match(html, /<input[^>]*hidden=""[^>]*aria-label="Tamanho"/);
    assert.doesNotMatch(html, /<span aria-hidden="true">pt<\/span>/);
    const buttons = [...html.matchAll(/<button\b[^>]*>/g)].map(match => match[0]);
    assert.equal(buttons.length, 3);
    assert.match(buttons[0], /aria-label="Aumentar/);
    assert.match(buttons[1], /aria-label="Diminuir/);
    assert.match(buttons[2], /class="sd-stepper-inheritance"/);
    assert.doesNotMatch(buttons[2], /disabled/);
    const own = render(presentation, .5, true);
    assert.doesNotMatch(own, /sd-origin-field-label|<input[^>]* hidden=""/);
    assert.match(own, /<button[^>]*aria-label="Diminuir[^>]*disabled=""/);
    for (const value of [undefined, null, NaN, Infinity]) {
      const unknown = render(presentation, value);
      assert.ok(unknown.includes('aria-description="' + origin + '"'));
      assert.doesNotMatch(unknown, /· 0,5|\(0,5 pt\)/);
    }
  }
});
