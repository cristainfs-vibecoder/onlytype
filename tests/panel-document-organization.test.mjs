import './style-i18n-fixture.mjs';
import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/apiBuilder.js');
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from './style-i18n-fixture.mjs';
import {defaultOrganization,moveStyle,styleKey,displayStyles,reconcileOrganization} from '../extensions/style-editor/ui/src/panel-organization.js';
const commands=await readFile(new URL('../extensions/style-editor/plugin/panel-commands.js',import.meta.url),'utf8');
const key='Scopel.StylePanel.Organization';
const styles=[{id:'1',type:'paragraph',name:'Corpo'},{id:'2',type:'paragraph',name:'Meu favorito'}];
const configured=()=>moveStyle({...defaultOrganization(),view:'list'},styles,styleKey(styles[1]),'_all',styleKey(styles[0]),true);
function native(raw=null){const properties=new Map(raw===null?[]:[[key,raw]]);let writes=0;const api={GetDocument:()=>({GetCustomProperties:()=>({Get:name=>properties.get(name)??null,Add:(name,value)=>{properties.set(name,value);writes++;return true;}})})};return{properties,get writes(){return writes},read:()=>vm.runInNewContext(commands+'\nreadPanelOrganization(Api)',{Api:api}),write:(organization, scope={})=>vm.runInNewContext(commands+'\nwritePanelOrganization(Api, input)',{Api:api,input:{panelOrganization:organization,panelOrganizationPrevious:properties.get(key)??null,...scope}})};}
test('native organization metadata reads and updates only its own property without duplicates',()=>{const n=native();n.properties.set('Other.Property','keep');assert.equal(n.read().organization,null);const raw=JSON.stringify(configured());assert.equal(n.write(raw).saved,true);assert.equal(n.read().organization,raw);assert.equal(n.write(raw).unchanged,true);assert.equal(n.writes,1);assert.equal(n.properties.get('Other.Property'),'keep');});
test('native writes reject malformed and future-version metadata before touching the document',()=>{for(const raw of ['not JSON',JSON.stringify({version:99}),'x'.repeat(262145)]){const n=native();assert.ok(n.write(raw).error);assert.equal(n.writes,0);}const n=native(JSON.stringify({version:99}));assert.ok(n.write(JSON.stringify(configured())).error);assert.equal(n.writes,0);});
async function store(options={}){const {createOrganizationStore}=await import('../extensions/style-editor/ui/src/panel-organization-storage.js');const n=native(options.raw??null);const changes=[],errors=[];const s=createOrganizationStore({legacy:options.legacy??null,read:()=>n.read().organization,write:async raw=>{const result=n.write(raw);if(result.error)throw Error(result.error);return result;},onChange:v=>changes.push(v),onError:e=>errors.push(e),...options.adapters});return{s,n,changes,errors};}
test('embedded organization beats a different local preference; opening it does not write',async()=>{const f=await store({raw:JSON.stringify(configured()),legacy:JSON.stringify(defaultOrganization())});f.s.load();assert.equal(f.s.value.sort,'manual');assert.equal(f.n.writes,0);assert.equal(displayStyles(styles,f.s.value,'').list[0].name,'Meu favorito');});
test('a valid legacy organization migrates once only when the file has no property',async()=>{const f=await store({legacy:JSON.stringify(configured())});f.s.load();await f.s.idle();assert.equal(f.n.writes,1);assert.equal(f.s.value.sort,'manual');f.s.load();await f.s.idle();assert.equal(f.n.writes,1);});
test('files without metadata or legacy preferences stay clean; undo and redo adopt native data without rewriting',async()=>{const f=await store();f.s.load();assert.equal(f.n.writes,0);await f.s.update(()=>configured());assert.equal(f.n.writes,1);const saved=f.n.properties.get(key);f.n.properties.delete(key);f.s.load();assert.equal(f.s.value.sort,'az');assert.equal(f.n.writes,1);f.n.properties.set(key,saved);f.s.load();assert.equal(f.s.value.sort,'manual');assert.equal(f.n.writes,1);});
test('failed native persistence restores confirmed state and reports the failure',async()=>{const f=await store({adapters:{write:async()=>{throw Error('write failed')}}});f.s.load();await f.s.update(()=>configured());assert.equal(f.s.value.sort,'az');assert.match(f.errors.at(-1),/write failed/);});
test('unknown document versions are preserved and cannot be overwritten by local data or controls',async()=>{const f=await store({raw:JSON.stringify({version:99}),legacy:JSON.stringify(configured())});f.s.load();await f.s.update(()=>configured());assert.equal(f.n.writes,0);assert.ok(f.errors.length);assert.equal(f.n.properties.get(key),JSON.stringify({version:99}));});
test('repeated loads cannot unblock unknown versions and an early edit first reads the file',async()=>{const blocked=await store({raw:JSON.stringify({version:99})});blocked.s.load();blocked.s.load();await blocked.s.update(()=>configured());assert.equal(blocked.n.writes,0);const early=await store({raw:JSON.stringify(configured())});await early.s.update(current=>({...current,view:'groups'}));assert.equal(early.s.value.sort,'manual');assert.equal(early.s.value.view,'groups');});
test('renaming a style moves its saved ordering key in the same native style action',async()=>{const source=await readFile(new URL('../extensions/style-editor/plugin/commands.js',import.meta.url),'utf8');const oldKey=styleKey(styles[1]),newKey=styleKey({...styles[1],name:'Favorito renomeado'});let raw=JSON.stringify({...configured(),overrides:{[oldKey]:'body'}}),name='Meu favorito';let writes=0;const style={GetType:()=> 'paragraph',GetName:()=>name,ToJSON:()=>'{"styleId":"favorite"}',GetTextPr:()=>({}),GetParaPr:()=>({}),SetName:v=>{name=v;return true}};const Api={GetDocument:()=>({GetStyle:()=>style,GetAllStyles:()=>[style],GetCustomProperties:()=>({Get:()=>raw,Add:(key,value)=>{raw=value;writes++;return true}})})};const result=vm.runInNewContext(source+'\nwriteStyle()',{Api,Asc:{scope:{styleName:name,styleChanges:{name:'Favorito renomeado'}}}});assert.equal(result.saved,true,result.error);assert.equal(writes,1);const saved=JSON.parse(raw);assert.equal(saved.orders._all[0],newKey);assert.equal(saved.overrides[newKey],'body');assert.equal(saved.overrides[oldKey],undefined);});
test('style edits freeze the current grouping and ordering so reconciliation survives reopening',async()=>{const{organizationForStyleEdit}=await import('../extensions/style-editor/ui/src/panel-organization.js');const before=[{id:'p',type:'paragraph',name:'Meu estilo',outlineLevel:null}];const organization=organizationForStyleEdit(defaultOrganization(),before);const changed=[{...before[0],outlineLevel:1}];assert.equal(displayStyles(changed,organization,'').groups.find(g=>g.styles.some(s=>s.id==='p')).id,'other');const reopened=JSON.parse(JSON.stringify(organization));assert.equal(displayStyles(changed,reopened,'').groups.find(g=>g.styles.some(s=>s.id==='p')).id,'other');assert.deepEqual(reopened.orders.other,[styleKey(before[0])]);});
test('a migration cannot overwrite document organization introduced while its native write was queued',async()=>{const n=native();const raw=JSON.stringify(configured());n.properties.set(key,raw);const result=vm.runInNewContext(commands+'\nwritePanelOrganization(Api, input)',{Api:{GetDocument:()=>({GetCustomProperties:()=>({Get:()=>raw,Add:()=>{throw Error('Must not overwrite file metadata')}})})},input:{panelOrganization:JSON.stringify(defaultOrganization()),panelOrganizationOnlyIfMissing:true}});assert.equal(result.saved,true,result.error);assert.equal(result.unchanged,true);});
test('a successful retry clears the previous persistence error',async()=>{let fail=true;let nativeRaw=null;const f=await store({adapters:{read:()=>nativeRaw,write:async raw=>{if(fail)throw Error('temporary failure');nativeRaw=raw;return{saved:true}}}});f.s.load();await f.s.update(()=>configured());assert.ok(f.s.message);fail=false;await f.s.update(()=>configured());assert.equal(f.s.message,'');assert.equal(f.s.value.sort,'manual');});

test('the first change of outline level prepares persisted positions for a DOCX without organization metadata', async () => {
 const {prepareStyleOrganization} = await import('../extensions/style-editor/ui/src/panel-organization-storage.js');
 const style = {GetName: () => 'Meu estilo', GetType: () => 'paragraph', ToJSON: () => '{"styleId":"p"}'};
 const api = {GetDocument: () => ({
  GetCustomProperties: () => ({Get: () => null}),
  GetDefaultParaPr: () => ({ToJSON: () => '{}'}),
  GetAllStyles: () => [style],
 })};
 assert.equal(prepareStyleOrganization(api, 'Meu estilo', {bold:true}), null);
 const plan = prepareStyleOrganization(api, 'Meu estilo', {paragraphNative:{OutlineLvl:0}});
 assert.equal(plan?.before, null);
 const reopened = JSON.parse(plan.after);
 const catalog = [{id:'p', type:'paragraph', name:'Meu estilo', outlineLevel:1}];
 assert.equal(displayStyles(catalog, reopened, '').groups.find(g => g.styles.some(s => s.id === 'p')).id, 'other');
});

test('a native rename keeps its saved group and order during the first panel refresh', () => {
 const oldStyle = {...styles[1], outlineLevel:1};
 const renamed = {...oldStyle, name:'Favorito renomeado'};
 const oldCatalog = [oldStyle,styles[0]];
 const newCatalog = [renamed,styles[0]];
 const newKey = styleKey(renamed);
 const order = [newKey,styleKey(styles[0])];
 const saved = {...defaultOrganization(),overrides:{[newKey]:'other'},orders:{other:order,_original:order}};
 const result = reconcileOrganization(saved,oldCatalog,newCatalog);
 assert.equal(result.overrides[newKey],'other');
 assert.deepEqual(result.orders.other,order);
 assert.deepEqual(result.orders._original,order);
});

test('a stale panel write preserves a group added by another panel when switching to list view', async () => {
 const {createOrganizationStore} = await import('../extensions/style-editor/ui/src/panel-organization-storage.js');
 const {createGroup, parseOrganization} = await import('../extensions/style-editor/ui/src/panel-organization.js');
 const f = native();
 const options = {
  read: () => f.read().organization,
  write: (raw, {onlyIfMissing, previous}) => f.write(raw, {panelOrganizationOnlyIfMissing:onlyIfMissing, panelOrganizationPrevious:previous}),
 };
 const a = createOrganizationStore(options), b = createOrganizationStore(options);
 a.load(); b.load();
 await a.update(value => createGroup(value, 'Conferência'));
 await b.update(value => ({...value, view:'list'}));
 const saved = parseOrganization(f.read().organization);
 assert.equal(saved.view, 'list');
 assert.ok(saved.groups.some(group => group.name === 'Conferência'));
});

test('a panel waits for a coeditor holding the native property lock before reapplying its change', async () => {
 const {createOrganizationStore} = await import('../extensions/style-editor/ui/src/panel-organization-storage.js');
 const {createGroup, parseOrganization} = await import('../extensions/style-editor/ui/src/panel-organization.js');
 const f = native();
 let unlock, confirmLocked;
 const first = createOrganizationStore({
  read: () => f.read().organization,
  write: async (raw, {previous}) => {
   await new Promise(resolve => { unlock = resolve; });
   return f.write(raw, {panelOrganizationPrevious:previous});
  },
 });
 let locked = true;
 const second = createOrganizationStore({
  read: () => f.read().organization,
  write: (raw, {previous}) => {
   if (locked) { confirmLocked(); return {locked:true}; }
   return f.write(raw, {panelOrganizationPrevious:previous});
  },
 });
 first.load(); second.load();
 const bothStarted = new Promise(resolve => { confirmLocked = resolve; });
 const a = first.update(value => createGroup(value, 'Primeiro grupo'));
 const b = second.update(value => createGroup(value, 'Segundo grupo'));
 await bothStarted;
 unlock();
 assert.equal(await a, true);
 locked = false;
 assert.equal(await b, true);
 const saved = parseOrganization(f.read().organization);
 assert.deepEqual(saved.groups.filter(group => group.id.startsWith('custom-')).map(group => group.name), ['Primeiro grupo','Segundo grupo']);
});

test('the SDK applies queued coedits and writes within the native lock callback', { skip }, async () => {
 const sdk = await readFile(new URL('../validation/sources/sdkjs/word/apiBuilder.js', import.meta.url), 'utf8');
 const method = sdk.match(/ApiDocument\.prototype\["RunStyleCommand"\] = function[\s\S]+?\n\t};/)?.[0];
 assert.ok(method, 'the native lock must cover the command itself');
 function ApiDocument() {}
 vm.runInNewContext(method, {ApiDocument, AscCommon:{changestype_CustomPr:81,changestype_Document_Styles:13,changestype_2_AdditionalTypes:15}});
 const editor = new ApiDocument();
 const calls = [];
 let grant, peerApplied, selection;
 editor.Document = {
  Api:{
   _runBuilderScript: operation => { calls.push('start'); operation(); },
   onEndBuilderScript: done => { calls.push('finish'); done(true); },
  },
  IsSelectionLocked(type, data, fast, ignore, callback) { selection = {type, data}; grant = callback; },
  CollaborativeEditing:{
   canSendChanges: () => true,
   Have_OtherChanges: () => true,
   Apply_Changes: done => { calls.push('apply peer changes'); peerApplied = done; },
  },
 };
 editor.RunStyleCommand(() => { calls.push('write'); return {saved:true}; }, result => calls.push(result.saved), {styles:true,organization:true});
 assert.equal(selection.type,13);
 assert.equal(selection.data.Type,15);
 assert.deepEqual(Array.from(selection.data.Types),[81]);
 assert.deepEqual(calls, []);
 grant(false);
 assert.deepEqual(calls, ['apply peer changes']);
 peerApplied();
 assert.deepEqual(calls, ['apply peer changes','start','write','finish',true]);
 editor.RunStyleCommand(() => {}, () => {}, {organization:true});
 assert.equal(selection.type,81);
 assert.equal(selection.data,null);
 editor.RunStyleCommand(() => {}, () => {}, {styles:true});
 assert.equal(selection.type,13);
 assert.equal(selection.data,null);
});

test('a first rename preserves the order of catalogs with 1,000 or 2,000 styles and long names', async () => {
 for (const count of [1000, 2000]) {
  const {prepareStyleOrganization} = await import('../extensions/style-editor/ui/src/panel-organization-storage.js');
  const catalog = Array.from({length:count},(_,index)=>({
   id:'fixture-'+index, type:'paragraph', name:'Estilo '+String(index).padStart(4,'0')+' '+ 'a'.repeat(108),
  }));
  let raw = null;
  const api = {GetDocument:()=>({
   GetCustomProperties:()=>({Get:()=>raw}),
   GetDefaultParaPr:()=>({ToJSON:()=>'{}'}),
   GetAllStyles:()=>catalog.map(style=>({GetName:()=>style.name,GetType:()=>style.type,ToJSON:()=>JSON.stringify({styleId:style.id})})),
  })};
  const plan = prepareStyleOrganization(api,catalog[500].name,{name:'Zulu'});
  const {parseOrganization} = await import('../extensions/style-editor/ui/src/panel-organization.js');
  const saved = parseOrganization(plan.after);
  assert.equal(saved.version, 2);
  const panel = native(plan.after);
  const view = JSON.stringify({...saved,view:'list'});
  assert.equal(panel.write(view).saved,true);
  assert.equal(panel.read().organization,view);
  const renamed = catalog.map(style=>style.id==='fixture-500'?{...style,name:'Zulu'}:style);
  const group = displayStyles(renamed,saved,'').groups.find(group=>group.id==='other');
  assert.equal(group.styles[500].name,'Zulu');
  assert.deepEqual(Object.keys(saved.overrides),[]);
  assert.ok(plan.after.length < 1024);
  const filtered = displayStyles(renamed, saved, 'Zulu');
  assert.equal(filtered.groups.find(group=>group.id==='other').styles[0].name,'Zulu');
  const withoutSuccessor = renamed.filter(style=>style.id!=='fixture-501');
  assert.equal(displayStyles(withoutSuccessor,saved,'').groups.find(g=>g.id==='other').styles[500].name,'Zulu');
  raw = plan.after;
  const successor = catalog[501].name;
  catalog[500].name = 'Zulu';
  const second = prepareStyleOrganization(api,successor,{name:'Aardvark'});
  catalog[501].name = 'Aardvark';
  const secondGroup = displayStyles(catalog,parseOrganization(second.after),'').groups.find(g=>g.id==='other');
  assert.deepEqual(secondGroup.styles.slice(499,503).map(s=>s.id),catalog.slice(499,503).map(s=>s.id));
  assert.ok(second.after.length < 2048);
 }
});

test('a style command expires only while waiting to write and cannot execute late', async () => {
 const source = await readFile(new URL('../extensions/style-editor/ui/src/panel-organization-storage.js',import.meta.url),'utf8');
 const declaration = source.match(/export (function runStyleCommand[\s\S]+?\n})/)?.[1];
 assert.ok(declaration);
 let elapsed, run, confirm, mutations = 0;
 const runStyleCommand = vm.runInNewContext(declaration+'\nrunStyleCommand', {
  setTimeout: callback => {elapsed=callback; return 1;},
  clearTimeout: () => {elapsed=null;},
 });
 const api = {GetDocument:()=>({RunStyleCommand(command, callback){run=command; confirm=callback;}})};
 const command = () => { mutations++; return {saved:true}; };
 const expired = assert.rejects(runStyleCommand(api,command,{},{}), /não confirmou/);
 elapsed();
 await expired;
 confirm(run());
 assert.equal(mutations,0,'a grant that arrives after the visible error cannot mutate the document');

 const pending = runStyleCommand(api,command,{},{});
 const result = run();
 assert.equal(elapsed,null,'the timer is cleared before writing');
 confirm(result);
 assert.deepEqual(await pending,{saved:true});
 assert.equal(mutations,1);
});
