import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { stylePages, stylePageAllowed, nextStylePage, availableStylePage } from '../extensions/style-editor/ui/src/style-pages.js';

test('approved navigation places optical alignment under character and composition under paragraph', () => {
  assert.deepEqual(stylePages.map(page => page.label), ['Geral', 'Fonte', 'Efeitos', 'Cor', 'Posição', 'Idioma', 'Alinhamento óptico', 'Maiúsculas', 'Recursos da fonte', 'Espaçamento', 'Fluxo e paginação', 'Tabulações', 'Bordas e fundo', 'Composição', 'Numeração', 'Fonte da numeração', 'Tabela']);
  assert.equal(stylePages.find(page => page.id === 'composition')?.title, 'Composição do parágrafo');
});

test('native context gates paragraph, table and marker pages independently', () => {
  for (const id of ['spacing', 'flow', 'tabs', 'borders', 'composition', 'optical']) {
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
  assert.equal(stylePageAllowed('optical', 'numbering'), false);
  assert.equal(stylePageAllowed('missing', 'paragraph'), false);
});

test('marker subeditor permits its three pages and keyboard skips disabled pages', () => {
  const enabled = stylePages.filter(page => stylePageAllowed(page.id, 'paragraph', { markerFontOpen: true, hasNumbering: true })).map(page => page.id);
  assert.deepEqual(enabled, ['color', 'case', 'numbering-font']);
  assert.equal(nextStylePage('font', 'ArrowUp', 'character'), 'general');
  assert.equal(nextStylePage('general', 'ArrowUp', 'character'), 'features');
  assert.equal(nextStylePage('features', 'ArrowDown', 'character'), 'general');
  assert.equal(nextStylePage('language', 'ArrowDown', 'paragraph'), 'optical');
  assert.equal(nextStylePage('language', 'ArrowDown', 'character'), 'case');
  assert.equal(nextStylePage('general', 'End', 'table'), 'table-rows');
  assert.equal(nextStylePage('numbering-font', 'Home', 'paragraph', { markerFontOpen: true, hasNumbering: true }), 'color');
});

test('style changes leave an available page when the destination has no numbering', () => {
  assert.equal(availableStylePage('numbering-font', 'paragraph', { hasNumbering: false }), 'numbering');
  assert.equal(availableStylePage('numbering-font', 'paragraph', { hasNumbering: true }), 'numbering-font');
  assert.equal(availableStylePage('numbering-font', 'character', { hasNumbering: false }), 'general');
  assert.equal(availableStylePage('font', 'character'), 'font');
});

test('table navigation offers five pages and disabled paragraph and numbering category rows',async()=>{
 const {stylePagesFor}=await import('../extensions/style-editor/ui/src/style-pages.js');
 const pages=stylePagesFor('table');assert.deepEqual(pages.filter(p=>p.group==='Tabela'||p.id.startsWith('table-')&&!p.category).map(p=>p.label),['Estrutura','Texto','Células','Bordas','Linhas']);
 assert.equal(pages.filter(p=>p.label==='Parágrafo').length,1);assert.equal(pages.filter(p=>p.label==='Numeração').length,1);assert.ok(!pages.some(p=>['spacing','flow','tabs','borders','composition','numbering-font'].includes(p.id)));
 assert.equal(nextStylePage('features','ArrowDown','table'),'table');assert.equal(nextStylePage('table','End','table'),'table-rows');assert.equal(stylePageAllowed('optical','table'),false);
 assert.deepEqual(stylePagesFor('paragraph'),stylePages);assert.deepEqual(stylePagesFor('character'),stylePages);assert.deepEqual(stylePagesFor('numbering'),stylePages);
});

test('PR39 optical page cannot apply paragraph-only properties to table owners',()=>{
 assert.equal(stylePageAllowed('optical','table'),false);
 assert.equal(nextStylePage('language','ArrowDown','table'),'case');
});
