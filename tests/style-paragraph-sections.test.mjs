import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
const requireUI = createRequire(new URL('../extensions/style-editor/ui/package.json', import.meta.url));
const React = requireUI('react'), { renderToStaticMarkup } = requireUI('react-dom/server'), { build } = requireUI('esbuild');
const built = await build({ stdin: { contents: 'export { ParagraphPanel } from "./ParagraphPanel.jsx"; export { InheritanceScope } from "./shared/components/InheritanceContext.jsx";', resolveDir: new URL('../extensions/style-editor/ui/src/', import.meta.url).pathname }, bundle: true, write: false, platform: 'node', packages: 'external', format: 'cjs', jsx: 'automatic', define: { 'import.meta.env.DEV': 'false', 'import.meta.hot': 'false' } });
const module = { exports: {} };
runInNewContext(built.outputFiles[0].text, { module, exports: module.exports, require: requireUI, document: { getElementById: () => null, documentElement: { lang: 'pt-BR' } }, console });
const state = { values: { OpticalMarginAlignment: false, ParagraphComposer: true, LastLineAdjustment: 0, OpticalIntensity: 40803, SpaceRedistribution: 21, 'Spacing.After': 4.233333333333333 }, sources: {}, inheritedSources: {} };
const render = (section, extra = {}) => renderToStaticMarkup(React.createElement(module.exports.ParagraphPanel, { section, state, onChange() {}, spacingRule: true, onSpacingRuleChange() {}, styleRule: true, onStyleRuleChange() {}, ...extra }));

test('spacing retains configured measures and excludes flow, optical and composer controls', () => {
  const html = render('spacing');
  assert.match(html, /aria-label="Espaço depois"[^>]*disabled=""[^>]*value="12"/);
  assert.match(html, /aria-label="À esquerda"/);
  assert.doesNotMatch(html, /Manter com o próximo|Ignorar espaçamento seguinte|Composição de parágrafo|Alinhamento ótico/);
});
test('flow owns contextual behavior without duplicating spacing or global composition', () => {
  const html = render('flow');
  assert.match(html, /Manter com o próximo/);
  assert.match(html, /Ignorar espaçamento seguinte/);
  assert.match(html, /Nível estrutural/);
  assert.doesNotMatch(html, /aria-label="Espaço depois"|Composição de parágrafo|Alinhamento ótico/);
});
test('composition shows breaks and spaces and the last-line controls', () => {
  const html = render('composition');
  assert.match(html, />Quebras e espaços<.*aria-label="Otimizar quebras de linha"/);
  assert.match(html, /Ajustar última linha/);
  assert.match(html, /aria-label="Redistribuição máxima entre palavras"[^>]*max="10"/);
  assert.doesNotMatch(html, /Alinhamento óptico|Manter com o próximo|Medida entre linhas/);
});

test('optical alignment has its own pane and remains a paragraph-style property', () => {
  const html = render('optical');
  assert.match(html, />Ajustes nas margens<.*Pontuação nas margens/);
  assert.match(html, /aria-label="Intensidade da pontuação"[^>]*max="100"/);
  assert.match(html, /aria-label="Intensidade das letras"[^>]*max="100"/);
  assert.doesNotMatch(html, /Otimizar quebras de linha|Ajustar última linha/);
});

test('paragraph typography offers native inheritance even when the surrounding dialog has inheritance disabled', () => {
  const { InheritanceScope, ParagraphPanel } = module.exports;
  const source = { kind: 'self' };
  const stateWithOverrides = { ...state, sources: { ParagraphComposer: source, LastLineAdjustment: source, OpticalMarginAlignment: source } };
  const markup = section => renderToStaticMarkup(React.createElement(InheritanceScope, { enabled: false, presentation: 'paragraph' },
    React.createElement(ParagraphPanel, { section, state: stateWithOverrides, onChange() {}, styleRule: false, styleRuleState: { source }, spacingRule: false, spacingRuleState: { source } })));
  assert.match(markup('flow'), /role="group"[^>]*aria-label="Próximo parágrafo sem recuo na primeira linha: [^"]+"/);
  assert.match(markup('flow'), /role="group"[^>]*aria-label="Ignorar espaçamento seguinte: [^"]+"/);
  assert.match(markup('composition'), /role="group"[^>]*aria-label="Otimizar quebras de linha: [^"]+"/);
  assert.match(markup('composition'), /role="group"[^>]*aria-label="Ajustar última linha: [^"]+"/);
  assert.match(markup('optical'), /role="group"[^>]*aria-label="Alinhamento óptico: [^"]+"/);
});
