import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const requireUI=createRequire(new URL('../extensions/style-editor/ui/package.json',import.meta.url));
const React=requireUI('react'),{renderToStaticMarkup}=requireUI('react-dom/server');
const {build}=requireUI('esbuild');
const compiled=await build({entryPoints:[fileURLToPath(new URL('../extensions/style-editor/ui/src/ListEditor.jsx',import.meta.url))],bundle:true,packages:'external',platform:'node',format:'cjs',jsx:'automatic',write:false,define:{'import.meta.env.DEV':'false'}});
const module={exports:{}};
runInNewContext(compiled.outputFiles[0].text,{require:requireUI,module,exports:module.exports,console,document:{getElementById:()=>({})},window:{parent:{Asc:{g_oLcidIdToNameMap:{}}}},URLSearchParams,AbortController});
const {ListEditor}=module.exports;
function fixture(loaded=true) {
 const text={'RFonts.Ascii':{name:'Source Serif 4'},'RFonts.HAnsi':{name:'Source Serif 4'},FontSize:10,Bold:false,Italic:false,Underline:false,Color:{kind:'auto',hex:'#000000'}};
 const paragraph={Jc:1,'Ind.Left':12.7,'Ind.FirstLine':-6.35,'Ind.Right':0,'Spacing.Before':0,'Spacing.After':0,'Spacing.Line':1.15,'Spacing.LineRule':1};
 const native=values=>({values,own:{},inherited:{...values},sources:Object.fromEntries(Object.keys(values).map(k=>[k,{kind:'paragraph'}])),inheritedSources:Object.fromEntries(Object.keys(values).map(k=>[k,{kind:'paragraph'}]))});
 return {list:loaded?{id:'list',bindings:[]}:null,bindingLevel:0,index:0,read:{snapshot:loaded?{format:'decimal',start:0,text:'%1.',restart:0,separator:'tab',alignment:'left',startOverride:-1,styles:[],formats:[{value:'decimal',name:'Decimal'}],nativeText:native(text),nativeParagraph:native(paragraph),nativeTabs:{values:[],inherited:[],types:{Left:0,Center:1,Right:2,Clear:3,Num:6},leaders:{None:0}}}:null},tabForm:{pending:false,position:null,editor:{position:36,alignment:'Left',leader:'None'}},fonts:['Source Serif 4'],highlights:[],onIndexChange(){},onTabFormChange(){},onCommitTabs(){},onLevelChange(){},onError(){}};
}
const render=props=>renderToStaticMarkup(React.createElement(ListEditor,props));
test('numbering exposes the three task groups even before choosing a list',()=>{
 const html=render(fixture(false));
 assert.match(html,/aria-label="Configuração do nível"/);
 for(const label of ['Lista e fonte','Sequência e posição','Parágrafo do nível'])assert.ok(html.includes(label),label);
});
test('the basic numbering view keeps sequence and paragraph controls out of the initial screen',()=>{
 const html=render(fixture());
 assert.match(html,/Família do marcador/);
 assert.match(html,/Início do nível/);
 assert.doesNotMatch(html,/aria-label="Texto da numeração"/);
 assert.doesNotMatch(html,/aria-label="Reiniciar numeração"/);
 assert.doesNotMatch(html,/aria-label="Tabulação em"/);
});
test('the sequence view retains editable numbering text without repeating marker font controls',()=>{
 const html=render({...fixture(),view:'sequence'});
 assert.match(html,/aria-label="Texto da numeração"/);
 assert.match(html,/aria-label="Reiniciar numeração"/);
 assert.doesNotMatch(html,/aria-label="Família do marcador"/);
});
test('marker formatting exposes the text origin and one persistent format menu',()=>{
 const html=render(fixture());
 assert.match(html,/Acompanhar o texto em tudo/);
 assert.match(html,/aria-label="Opções de formato"/);
 assert.doesNotMatch(html,/sd-inheritance-mark|sd-inheritance-badge/);
 assert.match(html,/value="Do texto"/);
});
test('advanced marker formatting offers the native fields in compact rows and two pages',()=>{
 const html=render({...fixture(),view:'font'});
 for(const label of ['Tachado do marcador','Caixa do marcador','Posição do marcador','Realce','Fundo do marcador','Cor da trama']) assert.ok(html.includes('aria-label="'+label+'"'),label);
 assert.match(html,/1 de 2/);
 assert.doesNotMatch(html,/sd-inheritance-badge/);
});


test('every numbering group keeps the nine levels reachable with one selection',()=>{
 for (const view of ['basic','font','sequence','paragraph']) {
  const html=render({...fixture(),view,index:1});
  assert.equal((html.match(/aria-label="Editar nível /g)||[]).length,9,view);
  const levels=html.match(/aria-label="Nível em edição"[\s\S]*?<\/div>/)[0];
  assert.equal((levels.match(/aria-pressed="true"/g)||[]).length,1,view);
 }
});
test('advanced font action belongs to the marker card alongside the reset action',()=>{
 const html=render(fixture());
 const card=html.match(/class="[^"]*sd-marker-basic[\s\S]*?<\/section>/)?.[0] || html.match(/class="[^"]*sd-marker-basic[\s\S]*?<\/article>/)?.[0] || '';
 assert.ok(card.includes('Opções avançadas da fonte'));
 assert.ok(card.includes('Acompanhar o texto em tudo'));
});
