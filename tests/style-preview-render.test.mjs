import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from './style-i18n-fixture.mjs';
import { panelStyles } from '../extensions/style-editor/ui/src/panel-model.js';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles('extensions/style-editor/ui/node_modules');
describe('style-preview-render', { skip }, async () => {
const requireUI = createRequire(new URL('../extensions/style-editor/ui/package.json', import.meta.url));
const { transformSync } = requireUI('esbuild');
const React = requireUI('react');
const { renderToStaticMarkup } = requireUI('react-dom/server');

async function renderPreview(style) {
  const source = await readFile(new URL('../extensions/style-editor/ui/src/StylePanel.jsx', import.meta.url), 'utf8');
  const start = source.indexOf('  const styleRow =');
  const end = source.indexOf('\n  return <Tooltip.Provider', start);
  assert.ok(start >= 0 && end > start, 'Actual style row renderer must be found');
  const row = source.slice(start, end);
  const compiled = transformSync(row + '\nstyleRow(style);', { loader: 'jsx', jsxFactory: 'React.createElement' });
  const Menu = Object.fromEntries(['Root', 'Trigger', 'Portal', 'Positioner', 'Popup', 'Item'].map(name => [name, () => null]));
  const Tooltip = { Root: ({ children }) => React.createElement(React.Fragment, null, children), Trigger: ({ render, children, ...props }) => React.cloneElement(render, props, children), Portal: () => null, Positioner: () => null, Popup: () => null };
  const icon = () => null;
  const element = runInNewContext(compiled.code, { React, Menu, Tooltip, CheckmarkRegular: icon, TextParagraphRegular: icon, TextCaseTitleRegular: icon, TableRegular: icon, TextNumberListLtrRegular: icon, IconButton: () => null, MoreHorizontalRegular: () => null, EditRegular: () => null,
    openStyleMenu: null, outsideClose: { current: false }, setOpenStyleMenu: () => {},
    style, styleKey: item => item.name, busy: false, query: '', current: '', menuActions: [], menuEditable: true });
  const html = renderToStaticMarkup(element);
  assert.doesNotMatch(html, /NaN|undefined/);
  return html;
}

test('the rendered style preview retains catalog typography, colors and numbering within the approved compact preview', async () => {
  const [style] = panelStyles({ defaults: { text: {}, paragraph: {} }, styles: [{ id: 'sample', name: 'Amostra', type: 'paragraph',
    text: { fontFamily: 'Minion 3', sz: 44, b: true, i: true, u: true, dstrike: true, smallCaps: true, caps: true,
      spacing: 40, position: 4, color: { r: 18, g: 52, b: 86 } }, paragraph: { jc: 'center', ind: { left: 720, right: 360, firstLine: -180 } },
    numbering: { level: 0, levels: [{ listFormat: 'decimal', listText: '%1.', listStart: 3 }] } }] });
  const html = await renderPreview(style);
  for (const declaration of ['font-family:&quot;Minion 3&quot;', '--sp-preview-size:22px', 'font-weight:700', 'font-style:italic', '--sp-document-color:#123456',
    'font-variant-caps:small-caps', 'text-transform:uppercase', 'letter-spacing:2pt', 'top:-2pt', 'text-decoration-line:underline line-through',
    'text-decoration-style:double']) assert.ok(html.includes(declaration), declaration);
  assert.ok(html.includes('3.\u00a0Amostra'));
  assert.ok(html.includes('aria-description="Amostra · Parágrafo"'));
  assert.doesNotMatch(html, /text-indent|padding-inline-start/);
});

test('the rendered preview honors inherited font size and explicit false without inventing a font color', async () => {
  const styles = panelStyles({ defaults: { text: {}, paragraph: {} }, styles: [
    { id: 'base', name: 'Base', type: 'paragraph', text: { fontFamily: 'Georgia', sz: 36, b: true, i: true }, paragraph: {} },
    { id: 'child', name: 'Filho', type: 'paragraph', base: 'base', text: { b: false, i: false }, paragraph: {} },
  ] });
  const html = await renderPreview(styles[1]);
  for (const declaration of ['font-family:&quot;Georgia&quot;', '--sp-preview-size:22px', 'font-weight:400', 'font-style:normal', '--sp-document-color:var(--ui-text)']) assert.ok(html.includes(declaration), declaration);
});

});
