import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { runInNewContext } from './style-i18n-fixture.mjs';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles('extensions/style-editor/ui/node_modules');
describe('contextual-spacing-ui', { skip }, async () => {
const requireUI = createRequire(new URL('../extensions/style-editor/ui/package.json', import.meta.url));
const React = requireUI('react'), { renderToStaticMarkup } = requireUI('react-dom/server'), { build } = requireUI('esbuild');
const built = await build({ entryPoints: [new URL('../extensions/style-editor/ui/src/ParagraphPanel.jsx', import.meta.url).pathname], bundle: true, write: false, platform: 'node', packages: 'external', format: 'cjs', jsx: 'automatic', define: { 'import.meta.env.DEV': 'false', 'import.meta.hot': 'false' }, external: ['react', 'react-dom', 'react/jsx-runtime'] });
const module = { exports: {} };
runInNewContext(built.outputFiles[0].text, { module, exports: module.exports, require: requireUI, document: { getElementById: () => null, documentElement: { lang: 'pt-BR' } }, console });
const { ParagraphPanel } = module.exports;
const state = { values: { 'Spacing.After': 4.233333333333333 }, sources: {}, inheritedSources: {} };
function render(active, extra = {}) { return renderToStaticMarkup(React.createElement(ParagraphPanel, { state, onChange() {}, spacingRule: active, onSpacingRuleChange() {}, ...extra })); }
function input(html, label) { return [...html.matchAll(/<input\b[^>]*>/g)].map(match => match[0]).find(tag => tag.includes('aria-label="' + label + '"')); }
test('active suppression disables After but preserves its configured value and leaves Before editable', () => {
  const html = render(true);
  assert.match(html, /Ignorar espaçamento seguinte/);
  const after = input(html, 'Espaço depois'), before = input(html, 'Espaço antes');
  assert.ok(after, 'After control exists');
  assert.match(after, /disabled=""/);
  assert.match(after, /value="12"/);
  assert.doesNotMatch(before, /disabled=""/);
  assert.doesNotMatch(input(render(false), 'Espaço depois'), /disabled=""/);
});

test('document spacing unit controls both fields, including zero and mixed imported units', () => {
  const html = render(false, { spacingUnit: 'inch', state: { ...state, values: { 'Spacing.BeforeLines': 0, 'Spacing.After': 4.233333333333333 } } });
  assert.match(html, /pol/);
  assert.match(input(html, 'Espaço antes'), /value="0"/);
  assert.match(input(html, 'Espaço depois'), /value="0.17"/);
});

});
