import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
const requireUI=createRequire(new URL('../extensions/style-editor/ui/package.json',import.meta.url));
const React=requireUI('react'),{renderToStaticMarkup}=requireUI('react-dom/server'),{build}=requireUI('esbuild');
const compiled=await build({stdin:{contents:"export {BorderPanel} from './BorderPanel.jsx'; export {TablePanel} from './TablePanel.jsx';",loader:'jsx',resolveDir:new URL('../extensions/style-editor/ui/src/',import.meta.url).pathname},bundle:true,write:false,platform:'node',packages:'external',format:'cjs',jsx:'automatic',define:{'import.meta.env.DEV':'false','import.meta.hot':'false'}});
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
test('table colors preserve controlled region and are not duplicated in Tabela',()=>{
 const state={regions:{wholeTable:{values:{fontFamily:'Arial'},own:{}},firstRow:{values:{fontFamily:'Georgia',background:{base:{kind:'rgb',hex:'#123456'}}},own:{}}}};
 const table=render(module.exports.TablePanel,{state,fonts:['Arial','Georgia'],section:'table',area:'firstRow'});
 assert.match(table,/Georgia/);assert.doesNotMatch(table,/Fundo da área|Cor do texto da área/);
 const color=render(module.exports.TablePanel,{state,fonts:[],section:'color',area:'firstRow'});
 assert.match(color,/Área da tabela · Primeira linha/);assert.match(color,/Fundo da área/);assert.match(color,/Cor do texto da área/);
 assert.doesNotMatch(color,/Família da área|Margens laterais/);
});
