import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { panelStyles } from '../extensions/style-editor/ui/src/panel-model.js';

const requireUI = createRequire(new URL('../extensions/style-editor/ui/package.json', import.meta.url));
const { transformSync } = requireUI('esbuild');
const React = requireUI('react');
const { renderToStaticMarkup } = requireUI('react-dom/server');

async function renderPreview(style) {
  const source = await readFile(new URL('../extensions/style-editor/ui/src/StylePanel.jsx', import.meta.url), 'utf8');
  const start = source.indexOf('  const styleRow =');
  const end = source.indexOf('\n  return <section', start);
  assert.ok(start >= 0 && end > start, 'Actual style row renderer must be found');
  const row = source.slice(start, end);
  const compiled = transformSync(row + '\nstyleRow(style);', { loader: 'jsx', jsxFactory: 'React.createElement' });
  const Menu = Object.fromEntries(['Root', 'Trigger', 'Portal', 'Positioner', 'Popup', 'Item'].map(name => [name, () => null]));
  const element = runInNewContext(compiled.code, { React, Menu, IconButton: () => null, MoreHorizontalRegular: () => null, EditRegular: () => null,
    openStyleMenu: null, outsideClose: { current: false }, setOpenStyleMenu: () => {},
    style, styleKey: item => item.name, busy: false, query: '', current: '', menuActions: [], menuEditable: true });
  const html = renderToStaticMarkup(element);
  assert.doesNotMatch(html, /NaN|undefined/);
  return html;
}

test('the rendered style preview retains catalog typography, colors, paragraph layout and numbering', async () => {
  const [style] = panelStyles({ defaults: { text: {}, paragraph: {} }, styles: [{ id: 'sample', name: 'Amostra', type: 'paragraph',
    text: { fontFamily: 'Minion 3', sz: 44, b: true, i: true, u: true, dstrike: true, smallCaps: true, caps: true,
      spacing: 40, position: 4, color: { r: 18, g: 52, b: 86 } }, paragraph: { jc: 'center', ind: { left: 720, right: 360, firstLine: -180 } },
    numbering: { level: 0, levels: [{ listFormat: 'decimal', listText: '%1.', listStart: 3 }] } }] });
  const html = await renderPreview(style);
  for (const declaration of ['font-family:&quot;Minion 3&quot;', 'font-size:22pt', 'font-weight:700', 'font-style:italic', 'color:#123456',
    'font-variant-caps:small-caps', 'text-transform:uppercase', 'letter-spacing:2pt', 'top:-2pt', 'text-decoration-line:underline line-through',
    'text-decoration-style:double', 'padding-inline-start:36pt', 'padding-inline-end:18pt', 'text-indent:-9pt', 'text-align:center']) assert.ok(html.includes(declaration), declaration);
  assert.ok(html.includes('3.\u00a0Amostra'));
});

test('the rendered preview honors inherited font size and explicit false without inventing a font color', async () => {
  const styles = panelStyles({ defaults: { text: {}, paragraph: {} }, styles: [
    { id: 'base', name: 'Base', text: { fontFamily: 'Georgia', sz: 36, b: true, i: true }, paragraph: {} },
    { id: 'child', name: 'Filho', base: 'base', text: { b: false, i: false }, paragraph: {} },
  ] });
  const html = await renderPreview(styles[1]);
  for (const declaration of ['font-family:&quot;Georgia&quot;', 'font-size:18pt', 'font-weight:400', 'font-style:normal', 'color:var(--ui-text)']) assert.ok(html.includes(declaration), declaration);
});
