import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
const requireUI = createRequire(new URL('../extensions/style-editor/ui/package.json', import.meta.url));
const React = requireUI('react'), { renderToStaticMarkup } = requireUI('react-dom/server'), { build } = requireUI('esbuild');
const built = await build({ entryPoints: [new URL('../extensions/style-editor/ui/src/ParagraphPanel.jsx', import.meta.url).pathname], bundle: true, write: false, platform: 'node', packages: 'external', format: 'cjs', jsx: 'automatic', define: { 'import.meta.env.DEV': 'false', 'import.meta.hot': 'false' } });
const module = { exports: {} };
runInNewContext(built.outputFiles[0].text, { module, exports: module.exports, require: requireUI, document: { getElementById: () => null, documentElement: { lang: 'pt-BR' } }, console });
const state = { values: { OpticalMarginAlignment: false, ParagraphComposer: true, 'Spacing.After': 4.233333333333333 }, sources: {}, inheritedSources: {} };
const render = (section, extra = {}) => renderToStaticMarkup(React.createElement(module.exports.ParagraphPanel, { section, state, onChange() {}, spacingRule: true, onSpacingRuleChange() {}, styleRule: true, onStyleRuleChange() {}, ...extra }));

test('spacing retains configured measures and excludes flow, optical and composer controls', () => {
  const html = render('spacing');
  assert.match(html, /aria-label="Espaço depois"[^>]*disabled=""[^>]*value="12"/);
  assert.match(html, /aria-label="À esquerda"/);
  assert.doesNotMatch(html, /Manter com o próximo|Ignorar espaçamento seguinte|Composição global|Alinhamento óptico/);
});
test('flow owns contextual behavior without duplicating spacing or global composition', () => {
  const html = render('flow');
  assert.match(html, /Manter com o próximo/);
  assert.match(html, /Ignorar espaçamento seguinte/);
  assert.match(html, /Nível estrutural/);
  assert.doesNotMatch(html, /aria-label="Espaço depois"|Composição global|Alinhamento óptico/);
});
test('optical and justification expose independent single native switches', () => {
  const optical = render('optical'), composer = render('justification');
  assert.match(optical, /Alinhamento óptico/);
  assert.doesNotMatch(optical, /Composição global|Manter com o próximo|Medida entre linhas/);
  assert.match(composer, /Composição global/);
  assert.doesNotMatch(composer, /Alinhamento óptico|Manter com o próximo|Medida entre linhas/);
});
