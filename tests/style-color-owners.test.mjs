import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { runInNewContext } from './style-i18n-fixture.mjs';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles('extensions/style-editor/ui/node_modules');
const sdkSkip = requiresLocalFiles('validation/sources/sdkjs/common/commonDefines.js');
describe('style-color-owners', { skip }, async () => {
const requireUI=createRequire(new URL('../extensions/style-editor/ui/package.json',import.meta.url));
const React=requireUI('react'),{renderToStaticMarkup}=requireUI('react-dom/server'),{build}=requireUI('esbuild');
const compiled=await build({stdin:{contents:"export {BorderPanel} from './BorderPanel.jsx'; export {TablePanel} from './TablePanel.jsx'; export {StyleSummary} from './StyleSummary.jsx'; export {ParagraphPanel} from './ParagraphPanel.jsx';",loader:'jsx',resolveDir:new URL('../extensions/style-editor/ui/src/',import.meta.url).pathname},bundle:true,write:false,platform:'node',packages:'external',format:'cjs',jsx:'automatic',define:{'import.meta.env.DEV':'false','import.meta.hot':'false'}});
const module={exports:{}};runInNewContext(compiled.outputFiles[0].text,{module,exports:module.exports,require:requireUI,document:{getElementById:()=>null,documentElement:{lang:'pt-BR'}},console});
const border={values:{'Brd.Bottom':{type:'single',size:.2,paint:{kind:'rgb',hex:'#123456'}},'Brd.Top':{type:'single',size:.4,paint:{kind:'rgb',hex:'#654321'}}},sources:{},inheritedSources:{}};
const render=(Component,props)=>renderToStaticMarkup(React.createElement(Component,{onChange(){},...props}));
test('border colors move to Cor and use the selected side shared with border details',()=>{
 const color=render(module.exports.BorderPanel,{state:border,page:'color',side:'Top'});
 assert.match(color,/Borda do parágrafo · Superior/);assert.match(color,/Cor da borda/);
 assert.doesNotMatch(color,/Lado em edição|Espessura|Opções de fundo/);
 const details=render(module.exports.BorderPanel,{state:border,page:'borders',side:'Top'});
 assert.match(details,/Espessura/);assert.doesNotMatch(details,/Cor da borda|Cor base do parágrafo|Opções de fundo/);
});
test('table region colors belong to Texto and Células; character Cor stays outside the table pages',()=>{
 const region={values:{fontFamily:'Georgia',background:{base:{kind:'rgb',hex:'#123456'}}},own:{},inherited:{}};
 const state={regions:{wholeTable:{values:{},own:{},inherited:{}},firstRow:region}};
 const text=render(module.exports.TablePanel,{state,fonts:['Georgia'],page:'table-text',area:'firstRow'});
 assert.match(text,/Cor do texto da área/);assert.doesNotMatch(text,/Cor de fundo/);
 const cells=render(module.exports.TablePanel,{state,fonts:[],page:'table-cells',area:'firstRow'});
 assert.match(cells,/Cor de fundo/);assert.doesNotMatch(cells,/Cor do texto da área/);
});

test('table pages render the approved area bar, row restrictions and DOCX off guards',()=>{
 const own={},values={rowHeight:{rule:2,value:4},tableHeader:true,tableSpacing:3},inherited={...values,background:{none:false},tableBackground:{none:false}};
 const region={values,own,inherited};const names=['wholeTable','firstRow','lastRow','firstColumn','lastColumn','bandedRow','bandedRowEven','bandedColumn','bandedColumnEven','topLeftCell','topRightCell','bottomLeftCell','bottomRightCell'];
 const state={regions:Object.fromEntries(names.map(key=>[key,region]))};
 const rows=render(module.exports.TablePanel,{state,page:'table-rows',area:'firstRow'});
 assert.match(rows,/Mapa das áreas da tabela/);assert.match(rows,/role="combobox"[^>]*aria-label="Área em edição"/);assert.doesNotMatch(rows,/<select|<optgroup/);assert.match(rows,/role="combobox"[^>]*aria-label="Regra"/);assert.match(rows,/aria-label="Repetir cabeçalho em cada página"[^>]*aria-disabled="true"/);
 const column=render(module.exports.TablePanel,{state,page:'table-rows',area:'firstColumn'});assert.match(column,/As opções de linha valem/);assert.doesNotMatch(column,/Não dividir a linha entre páginas/);
 const cells=render(module.exports.TablePanel,{state,page:'table-cells',area:'wholeTable'});assert.match(cells,/Editar em Estrutura/);assert.match(cells,/aria-label="Cor de fundo"/);assert.doesNotMatch(cells,/aria-label="Sem fundo"/);
 const borders=render(module.exports.TablePanel,{state,page:'table-borders',area:'wholeTable'});assert.match(borders,/Internas horizontais/);assert.match(borders,/Internas verticais/);
 const regional=render(module.exports.TablePanel,{state,page:'table-borders',area:'firstRow'});assert.doesNotMatch(regional,/Internas horizontais|Internas verticais/);
});

test('table controls and summary decode the SDK line constants and agree with ParagraphPanel', { skip: sdkSkip },async()=>{
 const defines=await readFile(new URL('../validation/sources/sdkjs/common/commonDefines.js',import.meta.url),'utf8');
 const rules=Object.fromEntries([...defines.matchAll(/var linerule_(AtLeast|Auto|Exact)\s*=\s*(0x[0-9a-f]+)/gi)].map(([,key,value])=>[key,Number(value)]));
 for(const [rule,tableLabel,paragraphLabel,summary] of [[rules.AtLeast,'Mínima','Pelo menos','mínima'],[rules.Exact,'Exata','Exatamente','exata']]){
  const region={values:{line:{rule,value:12*25.4/72},rowHeight:{rule,value:18*25.4/72}},own:{},inherited:{}};
  const state={regions:{wholeTable:region}};
  const text=render(module.exports.TablePanel,{state,page:'table-text'});assert.match(text,new RegExp('aria-label="Entrelinha"[^>]*>.*?'+tableLabel,'s'));
  const rows=render(module.exports.TablePanel,{state,page:'table-rows'});assert.match(rows,new RegExp('aria-label="Regra"[^>]*>.*?'+tableLabel,'s'));
  const description=render(module.exports.StyleSummary,{snapshot:{name:'Tabela',catalog:[],nativeTable:state},draft:{},type:'table',page:'table-rows',tableArea:'wholeTable'});assert.match(description,new RegExp('altura '+summary+' 18 pt'));
  const paragraph=render(module.exports.ParagraphPanel,{section:'spacing',spacingUnit:'pt',state:{values:{'Spacing.LineRule':rule,'Spacing.Line':12*25.4/72},sources:{},inheritedSources:{}}});assert.match(paragraph,new RegExp('aria-label="Entre linhas"[^>]*>.*?'+paragraphLabel,'s'));
 }
 for(const [value,label] of [[1,'Simples'],[1.25,'Múltipla']]){
  const region={values:{line:{rule:rules.Auto,value}},own:{},inherited:{}};
  const text=render(module.exports.TablePanel,{state:{regions:{wholeTable:region}},page:'table-text'});assert.match(text,new RegExp('aria-label="Entrelinha"[^>]*>.*?'+label,'s'));
  assert.match(text,new RegExp('<input(?=[^>]*aria-label="Valor da entrelinha")(?=[^>]*value="'+value+'")[^>]*>'));
  const paragraph=render(module.exports.ParagraphPanel,{section:'spacing',spacingUnit:'pt',state:{values:{'Spacing.LineRule':rules.Auto,'Spacing.Line':value},sources:{},inheritedSources:{}}});
  assert.match(paragraph,new RegExp('<input(?=[^>]*aria-label="Medida entre linhas")(?=[^>]*value="'+value+'")[^>]*>'));
 }
});
test('Ajuste uses the editorial select and table controls retain the shared width',async()=>{
 const region={values:{tableWidth:{type:3,value:100},tableLayout:1},own:{},inherited:{}};
 const state={regions:{wholeTable:region}};
 const structure=render(module.exports.TablePanel,{state,page:'table'});
 assert.match(structure,/<button(?=[^>]*class="app-select-trigger)(?=[^>]*aria-label="Ajuste")[^>]*>/);
 assert.doesNotMatch(structure,/class="sd-table-choice" aria-label="(?:Fixo|Ao conteúdo|À página)"/);
 const regional=render(module.exports.TablePanel,{state,page:'table-text'});assert.match(regional,/<button(?=[^>]*class="app-select-trigger)(?=[^>]*aria-label="Área em edição")[^>]*>/);
 const css=await readFile(new URL('../extensions/style-editor/ui/src/table.css',import.meta.url),'utf8');assert.match(css,/\.sd-table-area-select \.app-select-trigger\s*\{[^}]*width:220px; max-width:100%; height:32px/);
 const editorial=await readFile(new URL('../extensions/style-editor/ui/src/editor-layout.css',import.meta.url),'utf8');assert.match(editorial,/\.property-row :is\(\.app-select-trigger,\.sd-catalog-control,\.sd-native-color-trigger,\.sd-text-input\) \{ width:var\(--editorial-select-width\)/);
});

});
