import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from './style-i18n-fixture.mjs';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles('extensions/style-editor/ui/node_modules');
describe('marker-resources-render', { skip }, async () => {
const requireUI=createRequire(new URL('../extensions/style-editor/ui/package.json',import.meta.url));
const React=requireUI('react'),{renderToStaticMarkup}=requireUI('react-dom/server');
const {build}=requireUI('esbuild');
const compiled=await build({entryPoints:[fileURLToPath(new URL('../extensions/style-editor/ui/src/MarkerResources.jsx',import.meta.url))],bundle:true,packages:'external',platform:'node',format:'cjs',jsx:'automatic',write:false,define:{'import.meta.env.DEV':'false'}});
const module={exports:{}};
runInNewContext(compiled.outputFiles[0].text,{require:requireUI,module,exports:module.exports,console,document:{getElementById:()=>({})}});
const render=(own={},features=['liga','ss02','rlig'])=>renderToStaticMarkup(React.createElement(module.exports.MarkerResources,{catalog:{features:features.map(tag=>({tag,name:tag}))},state:{own,inherited:{FontFeatures:'ss02=1'}},own:own.FontFeatures,onChange(){}}));
test('the flat face catalog excludes structural features and shows automatic for inherited enabled features',()=>{
 const html=render();
 assert.equal((html.match(/role="combobox"/g)||[]).length,2);
 assert.equal((html.match(/<span class="app-select-value">Automático<\/span>/g)||[]).length,2);
 assert.doesNotMatch(html,/Categoria de recursos|Anterior|Próxima|<hr|aria-label="rlig"/);
});
test('authored off remains different from automatic and native ligature masks retain their own selection',()=>{
 const html=render({Ligatures:1,FontFeatures:'ss02=0'});
 assert.match(html,/<span class="app-select-value">Ativado<\/span>/);
 assert.match(html,/<span class="app-select-value">Desativado<\/span>/);
 assert.doesNotMatch(html,/<span class="app-select-value">Automático<\/span>/);
});
test('imported nonbinary alternates stay visible without being authored as another alternative',()=>{
 const html=render({FontFeatures:'ss02=3'},['ss02']);
 assert.match(html,/Alternativa 3 · importada/);
});

});
