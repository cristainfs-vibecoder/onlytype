import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { runInNewContext } from './style-i18n-fixture.mjs';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles('extensions/style-editor/ui/node_modules');
describe('style-font-pages', { skip }, async () => {
const requireUI = createRequire(new URL('../extensions/style-editor/ui/package.json', import.meta.url));
const React = requireUI('react'), { renderToStaticMarkup } = requireUI('react-dom/server'), { build } = requireUI('esbuild');
const built = await build({ entryPoints: [new URL('../extensions/style-editor/ui/src/FontPanel.jsx', import.meta.url).pathname], bundle: true, write: false, platform: 'node', packages: 'external', format: 'cjs', jsx: 'automatic', define: { 'import.meta.env.DEV': 'false', 'import.meta.hot': 'false' } });
const module = { exports: {} };
runInNewContext(built.outputFiles[0].text, { module, exports: module.exports, require: requireUI, document: { getElementById: () => null, documentElement: { lang: 'pt-BR' } }, console });
const nativeState = { values: { 'RFonts.Ascii': { name: 'Arial' }, 'RFonts.HAnsi': { name: 'Arial' }, FontSize: 12, Color: {kind:'rgb',hex:'#123456'}, Spacing: 0, Position: 0 }, own: {}, inherited: {}, sources: {}, inheritedSources: {} };
const props = { nativeState, values: { fontFamily:'Arial',fontSize:24,bold:false,italic:false,underline:false,tracking:0,position:0 }, fonts:['Arial'],highlights:[{value:'none',label:'Nenhum'}],onChange(){} };
const render = page => renderToStaticMarkup(React.createElement(module.exports.FontPanel, { ...props, page }));
test('Fonte exposes family and size without effects, color or resource duplicates', () => {
  const html=render('font');
  assert.match(html,/aria-label="Família"/);assert.match(html,/aria-label="Tamanho da fonte"/);
  assert.doesNotMatch(html,/Formato do caractere|Cor da fonte|Realce|Espaçamento|Ligaturas/);
});
test('Efeitos uses native boolean selects and one vertical alignment property', () => {
  const html=render('effects');
  for(const label of ['Negrito','Itálico','Sublinhado','Tachado','Sobrescrito','Subscrito'])assert.match(html,new RegExp('aria-label="'+label+'"'));
  assert.doesNotMatch(html,/aria-label="Família"|Cor da fonte|Ligaturas/);
});
test('Posição keeps tracking and baseline shift; Cor keeps native paint/highlight/shading only', () => {
  const position=render('position'),color=render('color');
  assert.match(position,/aria-label="Espaçamento"/);assert.match(position,/aria-label="Deslocamento"/);assert.doesNotMatch(position,/Cor da fonte|Ligaturas/);
  assert.match(color,/Cor da fonte/);assert.match(color,/Realce/);assert.match(color,/Fundo do caractere/);assert.doesNotMatch(color,/aria-label="Família"|Ligaturas/);
});

});
