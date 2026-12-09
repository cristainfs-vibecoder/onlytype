import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { runInNewContext } from './style-i18n-fixture.mjs';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles('extensions/style-editor/ui/node_modules');
describe('style-paragraph-sections', { skip }, async () => {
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

function balanceControl(html, label) {
  const tags = html.match(new RegExp('<[^>]+aria-label="' + label + '"[^>]*>', 'g')) || [];
  const tag = tags.find(tag => !tag.includes('role="group"'));
  assert.ok(tag, label);
  return tag;
}
function balanceDisabled(html, label, disabled) {
  assert.equal(/(?:disabled=""|aria-disabled="true")/.test(balanceControl(html, label)), disabled, label);
}

test('balanced lines follow the last-line island and stay available in styles without an outline level', () => {
  for (const OutlineLvl of [undefined, 9, -1, 0.5]) {
    const html = render('composition', { state: { ...state, values: { ...state.values, OutlineLvl, Jc: 1, BalanceLines: 110106 } } });
    assert.match(html, />Última linha<.*>Linhas equilibradas</);
    assert.doesNotMatch(html, /Disponível em estilos|Nível estrutural/);
    balanceDisabled(html, 'Equilibrar linhas', false);
    assert.doesNotMatch(html, /aria-label="Máximo de linhas"[^>]*disabled=""/);
  }
});

test('balanced lines reject justified alignment even with an effective heading level', () => {
  const html = render('composition', { state: { ...state, values: { ...state.values, OutlineLvl: 2, Jc: 3, BalanceLines: 110106 } } });
  assert.match(html, /Indisponível no alinhamento Justificado\. Use Otimizar quebras de linha\./);
  balanceDisabled(html, 'Equilibrar linhas', true);
  balanceDisabled(html, 'Evitar palavra curta no fim da linha', true);
});

test('an inherited or disabled balance profile leaves its toggle available and disables dependent controls', () => {
  for (const BalanceLines of [undefined, 100106]) {
    const html = render('composition', { state: { ...state, values: { ...state.values, OutlineLvl: 0, Jc: 1, BalanceLines } } });
    balanceDisabled(html, 'Equilibrar linhas', false);
    balanceDisabled(html, 'Forma', true);
    balanceDisabled(html, 'Evitar palavra curta no fim da linha', true);
    assert.match(html, /aria-label="Máximo de linhas"[^>]*min="2"[^>]*max="10"[^>]*step="1"[^>]*disabled=""[^>]*value="6"/);
  }
});

test('effective inherited heading and alignment enable balance controls and retain property inheritance', () => {
  for (const Jc of [0, 1, 2]) {
    const html = render('composition', { state: { ...state, values: { ...state.values, ParagraphComposer: false, OutlineLvl: 0, Jc, BalanceLines: 110106 },
      sources: { BalanceLines: { kind: 'self' } }, inheritedSources: { BalanceLines: { kind: 'style', name: 'Título base' } } } });
    assert.match(html, /role="group"[^>]*aria-label="Equilibrar linhas: /);
    for (const label of ['Equilibrar linhas', 'Forma', 'Evitar palavra curta no fim da linha', 'Máximo de linhas'])
      balanceDisabled(html, label, false);
    assert.doesNotMatch(html, /Disponível em estilos|Indisponível no alinhamento/);
  }
});

test('balanced lines disable incompatible profiles, Bidi and unsupported alignments without a justified note', () => {
  const values = { ...state.values, OutlineLvl: 0, Jc: 1, BalanceLines: 110106 };
  const unsupported = { ...values }; delete unsupported.BalanceLines;
  for (const next of [unsupported, { ...values, Bidi: true }, ...[undefined, null, -1, 4, 1.5, '1'].map(Jc => ({ ...values, Jc }))]) {
    const html = render('composition', { state: { ...state, values: next } });
    for (const label of ['Equilibrar linhas', 'Forma', 'Evitar palavra curta no fim da linha', 'Máximo de linhas'])
      balanceDisabled(html, label, true);
    assert.doesNotMatch(html, /Disponível em estilos|Indisponível no alinhamento/);
  }
});

function findElement(element, predicate) {
  for (const node of Array.isArray(element) ? element : [element]) {
    if (!node || typeof node !== 'object') continue;
    if (predicate(node)) return node;
    const found = findElement(node.props?.children, predicate);
    if (found) return found;
  }
}

test('balanced max-lines input rounds and clamps without clearing the profile on invalid input', () => {
  const updates = [];
  const tree = module.exports.ParagraphPanel({ section: 'composition', state: { ...state,
    values: { ...state.values, OutlineLvl: 0, Jc: 1, BalanceLines: 112106 } }, onChange: patch => updates.push(patch) });
  const element = findElement(tree, node => node.type?.name === 'BalanceLinesPanel');
  assert.ok(element);
  const panel = element.type(element.props);
  const maxLines = findElement(panel, node => node.props?.label === 'Máximo de linhas' && node.props.onValueChange);
  assert.ok(maxLines);
  for (const [input, expected] of [[2.4, 2], [6.5, 7], [9.9, 10], [-3, 2], [1, 2], [11, 10]]) {
    maxLines.props.onValueChange(input);
    assert.equal(updates.at(-1).paragraphNative.BalanceLines, 112100 + expected);
  }
  const count = updates.length;
  maxLines.props.onValueChange(NaN);
  findElement(panel, node => node.props?.label === 'Forma' && node.props.onValueChange).props.onValueChange(3);
  assert.equal(updates.length, count, 'failed encoding must not clear the profile');
  panel.props.onInherit();
  assert.equal(updates.at(-1).paragraphNative.BalanceLines, null, 'explicit inheritance remains available');
});

});
