import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source=await readFile(new URL('../extensions/style-editor/ui/src/StylePanel.jsx',import.meta.url),'utf8');
const start=source.indexOf('function preferenceStorageKey() {');
const end=source.indexOf('\n\nfunction GroupHeading',start);
assert(start>=0&&end>start,'Isolate the actual preference key function from the JSX module');
const helper=source.slice(start,end);
const id='e9078cb8-8456-480b-8f3a-7e7b5d23bdff',key='84dd540b-d725-45e5-b305-3990141c212d';
const expected=`onlyoffice.style-panel.organization.v1.${id}`;
const invoke=window=>runInNewContext(helper+'\npreferenceStorageKey()', {window,URL});
const crossOriginTop={get location(){throw Object.assign(new Error('Blocked cross-origin top access'),{name:'SecurityError'});}};
const editor=url=>({DocInfo:{get_Url:()=>url,get_Id:()=>{throw Error('The runtime engine key must not be used');}}});

test('same-origin test setup retains the document-scoped preference key',()=>{
  assert.equal(invoke({top:{location:{href:`http://127.0.0.1:8086/files/?document=${id}`}}}),expected);
});
test('production cross-origin layout reads the existing editor configuration without a document query',()=>{
  const e=editor(`http://host.docker.internal:4319/bridge/${id}/${key}/file?cap=synthetic-secret`);
  e.getJsApi=()=>{throw Error('No document/style query is permitted');};
  assert.equal(invoke({top:crossOriginTop,parent:{Asc:{editor:e}}}),expected);
});
test('reopening with a new native key preserves the document preference key',()=>{
  for(const nativeKey of [key,'bf295d85-f241-4440-a3c5-88e63cb6da45'])assert.equal(invoke({top:crossOriginTop,parent:{Asc:{editor:editor(`http://host/bridge/${id}/${nativeKey}/file`)}}}),expected);
});
test('a different bridge session keeps preferences separate',()=>{
  const other='9a563bfc-e9a6-4c36-98f4-bdc61e68e6ac';
  assert.equal(invoke({top:crossOriginTop,parent:{editor:editor(`http://host/bridge/${other}/${key}/file`)}}),`onlyoffice.style-panel.organization.v1.${other}`);
});
test('an unsupported or malformed source never creates a global shared preference key',()=>{
  for(const url of ['not a URL','http://host/something-else','http://host/bridge/not-a-uuid/key/file'])assert.equal(invoke({top:crossOriginTop,parent:{Asc:{editor:editor(url)}}}),null);
});
test('configuration without file metadata remains usable when top-level document id is accessible',()=>{
  assert.equal(invoke({top:{location:{href:`http://localhost/?document=${id}`}},parent:{Asc:{editor:{}}}}),expected);
});
