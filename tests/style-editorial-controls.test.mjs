import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { runInNewContext } from './style-i18n-fixture.mjs';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles('extensions/style-editor/ui/node_modules');
describe('style-editorial-controls', { skip }, async () => {
const requireUI=createRequire(new URL('../extensions/style-editor/ui/package.json',import.meta.url));
const React=requireUI('react'),{renderToStaticMarkup}=requireUI('react-dom/server'),{build}=requireUI('esbuild');
const compiled=await build({stdin:{contents:"export {Toggle} from './shared/components/ui.jsx';export {TabsPanel} from './TabsPanel.jsx';export {ShadingPanel} from './ShadingPanel.jsx';export {PropertyContext} from './shared/components/PropertyContext.jsx';export {PropertyOptions} from './shared/components/PropertyOptions.jsx';export {InheritanceScope} from './shared/components/InheritanceContext.jsx';",loader:'jsx',resolveDir:new URL('../extensions/style-editor/ui/src/',import.meta.url).pathname},bundle:true,write:false,platform:'node',packages:'external',format:'cjs',jsx:'automatic',define:{'import.meta.env.DEV':'false','import.meta.hot':'false'}});
const module={exports:{}};runInNewContext(compiled.outputFiles[0].text,{module,exports:module.exports,require:requireUI,document:{getElementById:()=>null,documentElement:{lang:'pt-BR'}},console});
const {InheritanceScope,PropertyContext,PropertyOptions,ShadingPanel}=module.exports;
const render=(component,props)=>renderToStaticMarkup(React.createElement(component,props));
test('disabled inheritance scope exposes neither contextual reset nor origin options',()=>{
  for(const component of [PropertyContext,PropertyOptions]){
    const child=React.createElement(component,{label:'Cor',source:{kind:'self'},onInherit(){},group:true},React.createElement('input',{'aria-label':'Cor'}));
    const html=render(InheritanceScope,{enabled:false,presentation:'marker',children:child});
    assert.doesNotMatch(html,/sd-property-context|Opções de cor|Definido neste/);
    const character=render(InheritanceScope,{enabled:true,presentation:'character',children:child});
    assert.match(character,component===PropertyContext?/sd-property-context/:/Opções de cor/);
  }
});
test('paragraph shading uses a none checkbox and one density select, retaining all 25 densities',()=>{
  const html=render(ShadingPanel,{state:{values:{Shd:{none:true,density:37}},sources:{},inheritedSources:{}},onChange(){}});
  assert.match(html,/type="checkbox"[^>]*aria-label="Sem fundo"[^>]*checked/);
  assert.match(html,/aria-label="Densidade do sombreamento"/);
  assert.doesNotMatch(html,/sd-shading-densities|Densidade 5%/);
});

test('empty tab stops do not expose a listbox with paragraph children',()=>{
 const html=render(module.exports.TabsPanel,{snapshot:{types:{Left:0},leaders:{None:0}},state:{values:[],removed:[]},editor:{position:36,alignment:'Left',leader:'None'}});
 assert.match(html,/Nenhuma parada/);assert.doesNotMatch(html,/role="listbox"/);
});
test('switch has an explicit name without an empty labelledby reference',()=>{
 const html=render(module.exports.Toggle,{label:'Manter linhas juntas',value:false});
 assert.match(html,/aria-label="Manter linhas juntas"/);assert.doesNotMatch(html,/aria-labelledby=""/);
});

});
