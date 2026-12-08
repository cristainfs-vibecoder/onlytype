import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles('extensions/style-editor/ui/node_modules');
describe('font-scripts-controls', { skip }, async () => {
const requireUI = createRequire(new URL('../extensions/style-editor/ui/package.json', import.meta.url));
const React = requireUI('react'), { transformSync } = requireUI('esbuild');

test('script controls emit only the edited native property, including false, zero and inheritance', async () => {
  const source = (await readFile(new URL('../extensions/style-editor/ui/src/FontScriptsPanel.jsx', import.meta.url), 'utf8')).replace(/^import .*;\n/gm, '').replace('export function', 'function');
  const context = { React, useMemo: fn => fn(), Island: 'island', PropertyRow: 'row', PropertyOptions: 'property', PropertyContext: 'context', CatalogPicker: 'catalog', NumericStepper: 'number', Toggle: 'toggle', AppSelect: 'select' };
  runInNewContext(transformSync(source + '\nresult=FontScriptsPanel;', { loader: 'jsx', jsxFactory: 'React.createElement' }).code, context);
  const changes = [], state = { values: { FontSizeCS: 17, BoldCS: true, ItalicCS: true, CS: true, RTL: true, 'RFonts.Hint': 2 }, sources: {}, inheritedSources: {}, themeFonts: {} };
  const original = JSON.stringify(state);
  const tree = context.result({ state, fonts: ['Arial'], onChange: delta => changes.push(JSON.parse(JSON.stringify(delta))) });
  const nodes = []; const walk = node => { if (!node || typeof node !== 'object') return; if (Array.isArray(node)) return node.forEach(walk); nodes.push(node); walk(node.props?.children); }; walk(tree);
  for (const [label, path, value] of [['Tamanho complexo', 'FontSizeCS', 14], ['Negrito complexo', 'BoldCS', false], ['Itálico complexo', 'ItalicCS', false], ['Escrita preferida', 'RFonts.Hint', 0], ['Usar escrita complexa', 'CS', false], ['Da direita para a esquerda', 'RTL', false]]) {
    const node = nodes.find(n => (n.props?.label === label || n.props?.labelText === label) && n.props.onValueChange);
    assert.ok(node, label); node.props.onValueChange(value); assert.deepEqual(changes.pop(), { textNative: { [path]: value } });
    for (const kind of ['property', 'context']) { nodes.find(n => n.type === kind && n.props.label === label).props.onInherit(); assert.deepEqual(changes.pop(), { textNative: { [path]: null } }); }
  }
  const catalogs = nodes.filter(n => n.type === 'catalog'); assert.equal(catalogs.length, 4);
  for (const [index, slot] of ['Ascii', 'HAnsi', 'EastAsia', 'CS'].entries()) {
    catalogs[index].props.onValueChange('font:Arial'); assert.deepEqual(changes.pop(), { textNative: { ['RFonts.' + slot]: { name: 'Arial' } } });
  }
  assert.equal(JSON.stringify(state), original, 'opening and editing controls never mutate the native snapshot');
});

});
