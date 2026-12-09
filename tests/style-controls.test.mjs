import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from './style-i18n-fixture.mjs';
import { readFile } from 'node:fs/promises';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles('extensions/style-editor/ui/node_modules');
describe('style-controls', { skip }, async () => {
const requireUI = createRequire(new URL('../extensions/style-editor/ui/package.json', import.meta.url));
const { build } = requireUI('esbuild');
const React = requireUI('react');
const { renderToStaticMarkup } = requireUI('react-dom/server');

test('numeric steppers expose one keyboard stop rather than their arrow buttons', async () => {
  const compiled = await build({ entryPoints: [fileURLToPath(new URL('../extensions/style-editor/ui/src/shared/components/ui.jsx', import.meta.url))], bundle: true, packages: 'external', platform: 'node', format: 'cjs', jsx: 'automatic', write: false, define: { 'import.meta.env.DEV': 'false' } });
  const module = { exports: {} };
  runInNewContext(compiled.outputFiles[0].text, { require: requireUI, module, exports: module.exports, console });
  const html = renderToStaticMarkup(React.createElement(module.exports.NumericStepper, { label: 'Tamanho', value: 16 }));
  const arrows = [...html.matchAll(/<button\b[^>]*>/g)].map(match => match[0]);
  assert.equal(arrows.length, 2);
  for (const arrow of arrows) assert.match(arrow, /tabindex="-1"/);
  assert.match(html, /<input[^>]*aria-label="Tamanho"/);
});

test('inherited measure displays its effective value and unit while keeping reset separate', async () => {
  const compiled = await build({ entryPoints: [fileURLToPath(new URL('../extensions/style-editor/ui/src/shared/components/ui.jsx', import.meta.url))], bundle: true, packages: 'external', platform: 'node', format: 'cjs', jsx: 'automatic', write: false, define: { 'import.meta.env.DEV': 'false' } });
  const module = { exports: {} };
  runInNewContext(compiled.outputFiles[0].text, { require: requireUI, module, exports: module.exports, console });
  const html = renderToStaticMarkup(React.createElement(module.exports.NumericStepper, { label: 'Tamanho', value: 16, inherited: true, onInherit() {} }));
  assert.match(html, /<input[^>]*value="16"/);
  assert.match(html, /<span[^>]*aria-hidden="true"[^>]*>pt<\/span>/);
});

test('the style dialog content leaves theme and close controls to the native editor frame', async () => {
  const source = await readFile(new URL('../extensions/style-editor/ui/src/App.jsx', import.meta.url), 'utf8');
  const compiled = await build({ stdin: { contents: source + '\nexport { App };', loader: 'jsx', resolveDir: fileURLToPath(new URL('../extensions/style-editor/ui/src/', import.meta.url)) }, loader: { '.css': 'empty' }, bundle: true, packages: 'external', platform: 'node', format: 'cjs', jsx: 'automatic', write: false, define: { 'import.meta.hot': 'false', 'import.meta.env.DEV': 'false' } });
  const module = { exports: {} };
  const document = { documentElement: { dataset: {} }, addEventListener() {}, getElementById: () => ({}) };
  // Portals have no server markup. Flatten only the portal shell for this
  // content assertion; focus, dismissal and keyboard are verified in the app.
  const dialogShell = { Root: ({ children }) => children, Portal: ({ children }) => children,
    Popup: ({ children, render, initialFocus, finalFocus, ref, ...props }) => React.createElement('section', props, children) };
  let forcedPanel;
  const require = name => name === 'react' ? { ...React, useState: initial => React.useState(initial === 'general' && forcedPanel ? forcedPanel : initial) } : name === 'react-dom/client' ? { createRoot: () => ({ render() {} }) } : name === '@base-ui/react/dialog' ? { Dialog: dialogShell } : requireUI(name);
  runInNewContext(compiled.outputFiles[0].text, { require, module, exports: module.exports, console, document, AbortController, URLSearchParams, location: { search: '?theme-type=dark' }, Asc: { plugin: {} } });
  const initial = { name: 'Amostra', type: 'paragraph', linked: false, values: { fontFamily: 'Arial', fontSize: 24 }, catalog: [{ id: 'test', name: 'Amostra', type: 'paragraph' }] };
  const html = renderToStaticMarkup(React.createElement(module.exports.App, { initial }));
  assert.doesNotMatch(html, /aria-label="(?:Tema claro|Tema escuro|Fechar)"/);
  assert.match(html, /aria-label="Selecionar estilo"/);
  assert.match(html, /Cancelar/);
  const numbered = renderToStaticMarkup(React.createElement(module.exports.App, { initial: { ...initial, type: 'numbering' } }));
  assert.match(numbered, /id="panel-general"/);
  const header = numbered.match(/<header[\s\S]*?<\/header>/)[0];
  assert.match(header, /aria-label="Selecionar estilo"/);
  assert.equal((numbered.match(/aria-label="Selecionar estilo"/g) || []).length, 1);
  const primary = numbered.match(/aria-label="Formatação do estilo"[\s\S]*?<\/nav>/)[0];
  assert.equal((primary.match(/<h3 role="presentation"/g) || []).length, 3, 'visual group headings are presentational inside the tablist');
  const tabIds = [...primary.matchAll(/id="tab-([^" ]+)"/g)].map(match => match[1]);
  assert.deepEqual(tabIds, ['general', 'font', 'effects', 'color', 'position', 'language', 'optical', 'case', 'features', 'spacing', 'flow', 'tabs', 'borders', 'composition', 'numbering', 'numbering-font', 'table']);
  for (const id of ['font', 'effects', 'position', 'language', 'optical', 'features', 'spacing', 'flow', 'tabs', 'borders', 'composition', 'table']) assert.match(primary, new RegExp('id="tab-' + id + '"[^>]*disabled=""'));
  assert.doesNotMatch(header, />Claro<|>Escuro<|>Voltar</);
  assert.doesNotMatch(numbered, /id="panel-font"/);
  const linked = { ...initial, linked: true, inheritanceCapabilities: { nativeReset: true }, nativeText: { values: { FontSize: 12, 'RFonts.Ascii': { name: 'Arial' }, 'RFonts.HAnsi': { name: 'Arial' }, 'Lang.Val': 1046 }, own: {}, inherited: {}, sources: {}, inheritedSources: {} } };
  for (const panel of ['general', 'font', 'language']) {
    forcedPanel = panel;
    const linkedHtml = renderToStaticMarkup(React.createElement(module.exports.App, { initial: linked }));
    assert.match(linkedHtml, new RegExp('id="panel-' + panel + '"'));
    assert.doesNotMatch(linkedHtml, /<fieldset[^>]*disabled=""/, `${panel} must remain editable for a linked style`);
    if (panel === 'general') {
      const baseControl = linkedHtml.match(/<button[^>]*aria-label="Baseado em"[^>]*>/)?.[0];
      assert.ok(baseControl, 'Baseado em control missing');
      assert.doesNotMatch(baseControl, /disabled=""/);
    }
  }
});

});
