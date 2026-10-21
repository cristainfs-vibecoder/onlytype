import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { readFile } from 'node:fs/promises';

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

test('the style dialog leaves theme and close controls to the native editor frame', async () => {
  const source = await readFile(new URL('../extensions/style-editor/ui/src/App.jsx', import.meta.url), 'utf8');
  const compiled = await build({ stdin: { contents: source + '\nexport { App };', loader: 'jsx', resolveDir: fileURLToPath(new URL('../extensions/style-editor/ui/src/', import.meta.url)) }, loader: { '.css': 'empty' }, bundle: true, packages: 'external', platform: 'node', format: 'cjs', jsx: 'automatic', write: false, define: { 'import.meta.hot': 'false', 'import.meta.env.DEV': 'false' } });
  const module = { exports: {} };
  const document = { documentElement: { dataset: {} }, addEventListener() {}, getElementById: () => ({}) };
  const require = name => name === 'react-dom/client' ? { createRoot: () => ({ render() {} }) } : requireUI(name);
  runInNewContext(compiled.outputFiles[0].text, { require, module, exports: module.exports, console, document, AbortController, URLSearchParams, location: { search: '?theme-type=dark' }, Asc: { plugin: {} } });
  const initial = { name: 'Amostra', type: 'paragraph', linked: false, values: { fontFamily: 'Arial', fontSize: 24 }, catalog: [{ id: 'test', name: 'Amostra', type: 'paragraph' }] };
  const html = renderToStaticMarkup(React.createElement(module.exports.App, { initial }));
  assert.doesNotMatch(html, /aria-label="(?:Tema claro|Tema escuro|Fechar)"/);
  assert.match(html, /aria-label="Selecionar estilo"/);
  assert.match(html, /Cancelar/);
});
