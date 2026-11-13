import test from 'node:test';
import assert from 'node:assert/strict';
import { stylePages, stylePageAllowed, nextStylePage, availableStylePage } from '../extensions/style-editor/ui/src/style-pages.js';

test('approved navigation keeps the 16 pages in editorial order', () => {
  assert.deepEqual(stylePages.map(page => page.label), ['Geral', 'Fonte', 'Efeitos', 'Cor', 'Posição', 'Idioma', 'Maiúsculas', 'Recursos da fonte', 'Espaçamento', 'Fluxo e paginação', 'Tabulações', 'Bordas e fundo', 'Avançado', 'Numeração', 'Fonte da numeração', 'Tabela']);
});

test('native context gates paragraph, table and marker pages independently', () => {
  for (const id of ['spacing', 'flow', 'tabs', 'borders', 'advanced']) {
    assert.equal(stylePageAllowed(id, 'paragraph'), true, id);
    assert.equal(stylePageAllowed(id, 'character'), false, id);
    assert.equal(stylePageAllowed(id, 'table'), false, id);
  }
  assert.equal(stylePageAllowed('table', 'table'), true);
  assert.equal(stylePageAllowed('table', 'paragraph'), false);
  assert.equal(stylePageAllowed('font', 'character'), true);
  assert.equal(stylePageAllowed('font', 'numbering'), false);
  assert.equal(stylePageAllowed('color', 'numbering'), true);
  assert.equal(stylePageAllowed('case', 'numbering'), true);
  assert.equal(stylePageAllowed('numbering-font', 'paragraph', { hasNumbering: false }), false);
  assert.equal(stylePageAllowed('numbering-font', 'paragraph', { hasNumbering: true }), true);
  assert.equal(stylePageAllowed('optical', 'paragraph'), false);
  assert.equal(stylePageAllowed('missing', 'paragraph'), false);
});

test('marker subeditor permits its three pages and keyboard skips disabled pages', () => {
  const enabled = stylePages.filter(page => stylePageAllowed(page.id, 'paragraph', { markerFontOpen: true, hasNumbering: true })).map(page => page.id);
  assert.deepEqual(enabled, ['color', 'case', 'numbering-font']);
  assert.equal(nextStylePage('font', 'ArrowUp', 'character'), 'general');
  assert.equal(nextStylePage('general', 'ArrowUp', 'character'), 'features');
  assert.equal(nextStylePage('features', 'ArrowDown', 'character'), 'general');
  assert.equal(nextStylePage('general', 'End', 'table'), 'table');
  assert.equal(nextStylePage('numbering-font', 'Home', 'paragraph', { markerFontOpen: true, hasNumbering: true }), 'color');
});

test('style changes leave an available page when the destination has no numbering', () => {
  assert.equal(availableStylePage('numbering-font', 'paragraph', { hasNumbering: false }), 'numbering');
  assert.equal(availableStylePage('numbering-font', 'paragraph', { hasNumbering: true }), 'numbering-font');
  assert.equal(availableStylePage('numbering-font', 'character', { hasNumbering: false }), 'general');
  assert.equal(availableStylePage('font', 'character'), 'font');
});
