import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultOrganization, displayStyles, moveStyle, readOrganization, reconcileOrganization, styleKey } from '../extensions/style-editor/ui/src/panel-organization.js';
import { previewSurface } from '../extensions/style-editor/ui/src/preview-surface.js';

const styles = [
  { id: 'a', type: 'paragraph', name: 'Primeiro', outlineLevel: 1 },
  { id: 'b', type: 'paragraph', name: 'Segundo', outlineLevel: 2 },
  { id: 'c', type: 'paragraph', name: 'Texto próprio', outlineLevel: null },
];
const names = (catalog, org, id) => displayStyles(catalog, org, '').groups.find(group => group.id === id).styles.map(style => style.name);

test('updating outline or base metadata preserves existing group and order', () => {
  const state = defaultOrganization();
  const next = styles.map(style => ({ ...style, outlineLevel: style.id === 'a' ? 8 : 1 }));
  const reconciled = reconcileOrganization(state, styles, next);
  assert.deepEqual(names(next, reconciled, 'headings'), ['Primeiro', 'Segundo']);
  assert.deepEqual(names(next, reconciled, 'other'), ['Texto próprio']);
  assert.deepEqual(names(styles, state, 'headings'), ['Primeiro', 'Segundo']);
});

test('manual placement survives style rename and catalog refresh without altering list sorting', () => {
  const state = moveStyle(defaultOrganization(), styles, styleKey(styles[1]), 'other', styleKey(styles[2]), true);
  const next = styles.map(style => ({ ...style, name: style.id === 'b' ? 'Novo nome' : style.name }));
  const reconciled = readOrganization(JSON.stringify(reconcileOrganization(state, styles, next)));
  assert.deepEqual(names(next, reconciled, 'other'), ['Novo nome', 'Texto próprio']);
  assert.equal(reconciled.sort, 'az');
});

test('engine catalog reordering does not change the original list order', () => {
  const state = { ...defaultOrganization(), view: 'list', sort: 'original' };
  const next = [styles[2], styles[0], styles[1]];
  const reconciled = readOrganization(JSON.stringify(reconcileOrganization(state, styles, next)));
  assert.deepEqual(displayStyles(next, reconciled, '').list.map(s => s.name), styles.map(s => s.name));
});

test('format-only catalog refresh leaves preferences untouched; new styles keep their automatic position', () => {
  const state = defaultOrganization();
  assert.equal(reconcileOrganization(state, styles, styles.map(style => ({ ...style, font: { bold: true } }))), state);
  const next = [{ id: 'd', name: 'Antes', type: 'paragraph', outlineLevel: 1 }, ...styles];
  const reconciled = reconcileOrganization(state, styles, next);
  assert.deepEqual(names(next, reconciled, 'headings'), ['Antes', 'Primeiro', 'Segundo']);
});

test('preview backgrounds give contrast to actual dark and light font colors without changing typography', () => {
  assert.equal(previewSurface('#000000')['--sp-preview-bg'], '#ffffff');
  assert.equal(previewSurface('#0f4761')['--sp-preview-bg'], '#ffffff');
  assert.equal(previewSurface('#ffffff')['--sp-preview-bg'], '#000000');
  assert.deepEqual(previewSurface(null), {});
  for (const color of ['#000000', '#0f4761', '#ffffff', '#808080']) {
    const surface = previewSurface(color);
    assert.equal('color' in surface, false);
    assert.equal('fontSize' in surface, false);
    assert.equal('fontFamily' in surface, false);
  }
});
