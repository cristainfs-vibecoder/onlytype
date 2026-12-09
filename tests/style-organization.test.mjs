import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultOrganization, displayStyles, styleKey, createGroup, renameGroup, moveStyle, moveGroup, readOrganization } from '../extensions/style-editor/ui/src/panel-organization.js';
import { panelStyles } from '../extensions/style-editor/ui/src/panel-model.js';

const styles = [
  { id: 'a', name: 'Heading 1', type: 'paragraph', outlineLevel: 1 },
  { id: 'b', name: 'Heading 2', type: 'paragraph', outlineLevel: null },
  { id: 'c', name: 'Heading 1 Char', type: 'character' },
  { id: 'd', name: 'Normal', type: 'paragraph' },
  { id: 'e', name: 'Quote', type: 'paragraph' },
  { id: 'f', name: 'Header', type: 'paragraph' },
  { id: 'g', name: 'TOC Heading', type: 'paragraph' },
  { id: 'h', name: 'Texto especial', type: 'paragraph' },
];

test('grouping distinguishes heading structure, name suggestions, character and page header without changing styles', () => {
  const before = JSON.stringify(styles);
  const result = displayStyles(styles, defaultOrganization(), '');
  assert.deepEqual(result.groups.map(g => [g.id, g.styles.map(s => s.name)]), [
    ['headings', ['Heading 1', 'Heading 2']], ['body', ['Normal']], ['quotes', ['Quote']],
    ['notes', ['Header']], ['toc', ['TOC Heading']], ['characters', ['Heading 1 Char']], ['other', ['Texto especial']],
  ]);
  assert.equal(JSON.stringify(styles), before);
});

test('paragraph outline is retained from the existing inherited JSON, including level zero and explicit body level', () => {
  const data = { defaults: { text: {}, paragraph: {} }, styles: [
    { id: 'base', name: 'Base', type: 'paragraph', text: {}, paragraph: { outlineLvl: 0 } },
    { id: 'child', name: 'Filho', type: 'paragraph', base: 'base', text: {}, paragraph: {} },
    { id: 'body', name: 'Corpo', type: 'paragraph', base: 'base', text: {}, paragraph: { outlineLvl: 9 } },
  ] };
  assert.deepEqual(panelStyles(data).map(s => s.outlineLevel), [1, 1, null]);
});

test('list sorting is natural and independent from group order; searching neither duplicates nor loses styles', () => {
  const input = [{ name: 'Heading 10', type: 'paragraph' }, { name: 'Heading 2', type: 'paragraph' }, { name: 'Citação', type: 'paragraph' }];
  const state = { ...defaultOrganization(), view: 'list', sort: 'az' };
  assert.deepEqual(displayStyles(input, state, '').list.map(s => s.name), ['Citação', 'Heading 2', 'Heading 10']);
  assert.deepEqual(displayStyles(input, state, 'citacao').list.map(s => s.name), ['Citação']);
  state.view = 'groups'; state.sort = 'za';
  assert.deepEqual(displayStyles(styles, state, '').groups[0].styles.map(s => s.name), ['Heading 1', 'Heading 2']);
});

test('manual assignment and group order survive a new engine style id without mutating the catalog', () => {
  let state = createGroup(defaultOrganization(), 'Meus estilos');
  const group = state.groups.find(g => g.name === 'Meus estilos');
  state = moveStyle(state, styles, styleKey(styles[1]), group.id);
  state = moveGroup(state, group.id, 'headings', true);
  const renewed = styles.map(s => ({ ...s, id: 'new-' + s.id }));
  const result = displayStyles(renewed, state, '');
  assert.equal(result.groups[0].id, group.id);
  assert.deepEqual(result.groups[0].styles.map(s => s.name), ['Heading 2']);
  assert.deepEqual(result.groups.find(g => g.id === 'headings').styles.map(s => s.name), ['Heading 1']);
  assert.equal(state.sort, 'az');
});

test('manual reordering preserves the visible order of other groups and can place a group last', () => {
  const input = [...styles, { name: 'Emphasis', type: 'character' }];
  const initial = defaultOrganization();
  const next = moveStyle(initial, input, styleKey(styles[1]), 'headings', styleKey(styles[0]), true);
  const groups = displayStyles(input, next, '').groups;
  assert.deepEqual(groups[0].styles.map(s => s.name), ['Heading 2', 'Heading 1']);
  assert.deepEqual(groups.find(g => g.id === 'characters').styles.map(s => s.name), ['Emphasis', 'Heading 1 Char']);
  assert.equal(moveGroup(next, 'headings', 'other', false).groups.at(-1).id, 'headings');
  assert.deepEqual(displayStyles(input, initial, '').groups[0].styles.map(s => s.name), ['Heading 1', 'Heading 2']);
});

test('group names reject blanks and duplicates; stale preferences cannot remove built-in groups', () => {
  assert.throws(() => createGroup(defaultOrganization(), ' '));
  assert.throws(() => renameGroup(defaultOrganization(), 'headings', 'textos'));
  const state = renameGroup(defaultOrganization(), 'headings', 'Estrutura');
  assert.equal(state.groups[0].name, 'Estrutura');
  assert.equal(readOrganization('{invalid').groups.length, 7);
  assert.equal(readOrganization(JSON.stringify({ version: 1, groups: [] })).groups.length, 7);
  assert.equal(readOrganization(JSON.stringify(state)).groups[0].name, 'Estrutura');
});


test('moving a style keeps automatic sorting in untouched groups when new catalog entries arrive', () => {
  const state = moveStyle(defaultOrganization(), styles, styleKey(styles[1]), 'headings', styleKey(styles[0]), true);
  const updated = [...styles, { name: 'A novo', type: 'character' }];
  const result = displayStyles(updated, state, '');
  assert.deepEqual(result.groups.find(g => g.id === 'characters').styles.map(s => s.name), ['A novo', 'Heading 1 Char']);
  assert.deepEqual(Object.keys(state.orders), ['headings']);
});


test('dropping on the upper half of a group header places the style first', () => {
  const state = moveStyle(defaultOrganization(), styles, styleKey(styles[1]), 'headings', undefined, true);
  assert.deepEqual(displayStyles(styles, state, '').groups[0].styles.map(s => s.name), ['Heading 2', 'Heading 1']);
});
