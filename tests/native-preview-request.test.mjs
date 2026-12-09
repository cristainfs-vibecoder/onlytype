import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from './style-i18n-fixture.mjs';

import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles('extensions/style-editor/ui/node_modules');
describe('native-preview-request', { skip }, async () => {
const {transformSync} = await import('../extensions/style-editor/ui/node_modules/esbuild/lib/main.js');
const source=await readFile(new URL('../extensions/style-editor/ui/src/NativePreview.jsx',import.meta.url),'utf8');
const script=transformSync(source.replace(/^import .*;\n/gm,'').replace('export function','function'),{loader:'jsx',jsxFactory:'h'}).code;
test('a zero-width preview performs no request preparation, scene construction or rendering, and resumes once visible', async()=>{
  for(const width of [0,300]) {
    let state=0,requests=0,scenes=0,renders=0;
    const cx={h:()=>null,useRef:()=>({current:{clientHeight:400}}),useState:()=>[state++===0?{}:width,()=>{}],useLayoutEffect(){},useEffect:fn=>fn(),
      window:{parent:{}},request(){requests++;return {prepared:{prepared:true}};},createNativePreviewScene(){scenes++;return {};},updateNativePreview:async()=>{renders++;return {};}};
    vm.runInNewContext(script+'\nNativePreview({request,snapshot:{},type:"paragraph"});',cx);
    await Promise.resolve();
    assert.deepEqual([requests,scenes,renders],width?[1,1,1]:[0,0,0]);
  }
});

});
