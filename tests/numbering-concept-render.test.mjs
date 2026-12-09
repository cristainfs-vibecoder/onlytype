import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from './style-i18n-fixture.mjs';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles('extensions/style-editor/ui/node_modules');
describe('numbering-concept-render', { skip }, async () => {
const requireUI=createRequire(new URL('../extensions/style-editor/ui/package.json',import.meta.url));
const React=requireUI('react'),{renderToStaticMarkup}=requireUI('react-dom/server');
const {build}=requireUI('esbuild');
const compiled=await build({entryPoints:[fileURLToPath(new URL('../extensions/style-editor/ui/src/ListEditor.jsx',import.meta.url))],bundle:true,packages:'external',platform:'node',format:'cjs',jsx:'automatic',write:false,define:{'import.meta.env.DEV':'false'}});
const module={exports:{}};
runInNewContext(compiled.outputFiles[0].text,{require:requireUI,module,exports:module.exports,console,document:{getElementById:()=>({})},window:{location:{search:''},parent:{Asc:{g_oLcidIdToNameMap:{}}}},URLSearchParams,AbortController});
const {ListEditor}=module.exports;
function fixture(loaded=true) {
 const text={'RFonts.Ascii':{name:'Source Serif 4'},'RFonts.HAnsi':{name:'Source Serif 4'},FontSize:10,Bold:false,Italic:false,Underline:false,Color:{kind:'auto',hex:'#000000'}};
 const paragraph={Jc:1,'Ind.Left':12.7,'Ind.FirstLine':-6.35,'Ind.Right':0,'Spacing.Before':0,'Spacing.After':0,'Spacing.Line':1.15,'Spacing.LineRule':1};
 const native=values=>({values,own:{},inherited:{...values},sources:Object.fromEntries(Object.keys(values).map(k=>[k,{kind:'paragraph'}])),inheritedSources:Object.fromEntries(Object.keys(values).map(k=>[k,{kind:'paragraph'}]))});
 return {list:loaded?{id:'list',bindings:[]}:null,bindingLevel:0,index:0,read:{snapshot:loaded?{format:'decimal',start:0,text:'%1.',restart:0,separator:'tab',alignment:'left',startOverride:-1,styles:[],formats:[{value:'decimal',name:'Decimal'}],nativeText:native(text),nativeParagraph:native(paragraph),nativeTabs:{values:[],inherited:[],types:{Left:0,Center:1,Right:2,Clear:3,Num:6},leaders:{None:0}}}:null},tabForm:{pending:false,position:null,editor:{position:36,alignment:'Left',leader:'None'}},fonts:['Source Serif 4'],highlights:[],onIndexChange(){},onTabFormChange(){},onCommitTabs(){},onLevelChange(){},onError(){}};
}
const render=props=>renderToStaticMarkup(React.createElement(ListEditor,props));
test('no list keeps the single Lista selector and hides level configuration and position',()=>{
 const html=render(fixture(false));
 assert.match(html,/Configurações do nível/);
 assert.match(html,/aria-label="Lista"/);
 assert.doesNotMatch(html,/Texto da numeração|Posição do número|Lista e fonte|Sequência e posição|Mais opções/);
});
test('configured numbering keeps pattern and Fonte together and exposes the real native position fields',()=>{
 const html=render(fixture());
 for(const label of ['Texto da numeração','Formato do número','Início do nível','Alinhamento do número','Número em','Início do texto','Após o número'])assert.ok(html.includes('aria-label="'+label+'"'),label);
 assert.match(html,/>Fonte do número…<\/span>/);
 assert.doesNotMatch(html,/Fonte…|Família do marcador|Opções avançadas|Mais opções/);
});
test('hierarchical lists expose one selected level in a horizontal group without other task groups',()=>{
 const html=render({...fixture(),list:{id:'list',bindings:[],levels:[{listText:'%1.'},{listText:'%1.%2.'}]},index:1});
 assert.equal((html.match(/aria-label="Editar nível /g)||[]).length,9);
 assert.match(html,/aria-label="Nível em edição"/);
 assert.doesNotMatch(html,/Configuração do nível|Lista e fonte|Parágrafo do nível/);
});
test('an inherited list shows its kind, level and source without exposing shared level editing',()=>{
 const html=render({...fixture(),inherited:{active:true,kind:'hierarchy',level:2,name:'Corpo Teste'}});
 assert.match(html,/Hierárquica · herdada/);
 assert.match(html,/Nível 3 herdado de Corpo Teste/);
 assert.doesNotMatch(html,/Editar nível|Estilo do nível|Início do nível|Fonte do número/);
});
test('marker font dialog gathers controls without language, level navigation or inner tabs',()=>{
 const html=render({...fixture(),view:'font'});
 for(const label of ['Família do marcador','Tamanho do marcador','Negrito','Itálico','Sublinhado','Tachado','Posição do marcador','Caixa do marcador','Realce do marcador','Fundo do marcador','Espaçamento','Deslocamento'])assert.ok(html.includes('aria-label="'+label+'"'),label);
 assert.doesNotMatch(html,/Opções da fonte|Idioma|1 de 2|Nível em edição/);
});

});
