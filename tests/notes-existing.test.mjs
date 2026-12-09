import pt from '../locales/pt-BR.json' with { type: 'json' };
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const engine=await readFile(new URL('../extensions/notes/engine.js',import.meta.url),'utf8');
function fixture(){
 function CDocument(){};
 class Text{constructor(value){this.Value=value;this.Type=1;}GetCodePoint(){return this.Value;}}
 class Space extends Text{constructor(){super(32);this.Type=2;}}
 class Tab extends Text{constructor(){super(9);this.Type=21;}GetCodePoint(){return 0;}}
 class Tabs{constructor(){this.Tabs=[];}Add(tab){this.Tabs.push(tab);}}
 class ParaTab{constructor(value,pos){this.Value=value;this.Pos=pos;}}
 class Props{put_Pos(){}put_NumRestart(){}put_NumFormat(){}put_NumStart(){}}
 runInNewContext(engine,{CDocument,Asc:{CAscFootnotePr:Props},AscWord:{CRunText:Text,CRunSpace:Space,CRunTab:Tab},CParaTabs:Tabs,CParaTab:ParaTab,tab_Left:0,para_FootnoteRef:64,para_EndnoteRef:74,para_Space:2,para_Tab:21,AscCommon:{changestype_Document_SectPr:12,changestype_CustomPr:81,changestype_2_AdditionalTypes:6,changestype_2_ElementsArray_and_Type:5},AscDFH:{historydescription_Document_SetFootnotePr:1},changestype_Paragraph_Content:1,changestype_None:0,changestype_2_ElementsArray_and_Type:2});
 const section={},other={},notes=[],endnotes=[],d=new CDocument();let actions=0,locked=false;
 Object.assign(d,{CustomProperties:{getAllProperties:()=>[],AddProperty(){}},IsSelectionLocked:(type,additional,fast,ignore,callback)=>callback(locked),CollaborativeEditing:{Have_OtherChanges:()=>false},GetCurrentSectionPr:()=>section,GetLocalNoteBounds:()=>({widthMm:100,markWidthMm:2}),GetFootnotesList:()=>notes,GetEndnotesList:()=>endnotes,StartAction(){actions++;},FinalizeAction(){},Recalculate(){},private_SetFootnotePr(){},private_SetEndnotePr(){}});
 function note(parts=[' ', 'Linked text'],sect=section,custom){
  const runs=parts.map(text=>({Content:Array.from(text,c=>c===' '?new Space():c==='\t'?new Tab():new Text(c.codePointAt(0))),RemoveFromContent(i,n){this.Content.splice(i,n);},AddToContent(i,v){this.Content.splice(i,0,v);}}));
  const mark=custom?Array.from(custom,c=>new Text(c.codePointAt(0))):[{Type:64,GetCodePoint:()=>0}];runs.unshift({Content:mark,RemoveFromContent(i,n){this.Content.splice(i,n);},AddToContent(i,v){this.Content.splice(i,0,v);}});
  const p={runs,CheckRunContent(fn){for(const r of runs)if(fn(r,0,r.Content.length))break;},Get_CompiledPr2(){return {ParaPr:{Tabs:this.tabs || {Tabs:[new ParaTab(0,4),new ParaTab(0,40)]}}};},Set_Tabs(t){this.tabs=t;}};
  const n={GetFirstParagraph:()=>p,GetReferenceSectPr:()=>sect,GetRef:()=>({CustomMark:custom}),IsCustomMarkFollows:()=>Boolean(custom)};notes.push(n);return{n,p,runs,text:()=>runs.map(r=>r.Content.map(c=>c.Type===64?'#':c.Type===21?'\t':String.fromCodePoint(c.GetCodePoint())).join('')).join('')};
 }
 const apply=(patch={})=>d.ApplyLocalNoteSettings({footnote:{format:0,start:1,restart:0,position:0,punctuation:'',spacing:'tab',tabMm:8.4666666667,applyToAll:true,...patch}},'footnote',false);
 return{d,notes,endnotes,note,apply,other,actions:()=>actions,setLocked:v=>locked=v};
}
test('Apply replaces existing spaces across runs with a native tab and preserves note text runs',async()=>{
 const f=fixture(),a=f.note([' ','  ','Linked text']),text=a.runs.at(-1),items=[...text.Content];
 await f.apply();assert.equal(a.text(),'#\tLinked text');assert.deepEqual(text.Content,items);assert.equal(a.runs.at(-1),text);
 assert.deepEqual(a.p.tabs.Tabs.map(t=>t.Pos),[40,8.4666666667]);await f.apply();assert.equal(a.text(),'#\tLinked text');assert.equal(f.actions(),2);
});
test('current-section apply preserves notes referenced in another section and the other class',async()=>{
 const f=fixture(),a=f.note(),b=f.note([' ','Other'],f.other);f.d.SectionsInfo={GetFirstParagraph:()=>({AddToContent(){}}),Find:()=>0};f.d.BookmarksManager={GetNewBookmarkId:()=>1};
 // Existing scoped entry avoids creating a bookmark in this content-focused test.
 f.d.CustomProperties.getAllProperties=()=>[{name:'ONLYOFFICE.LocalNoteSeparators.v1',asc_getValue:()=>JSON.stringify({version:1,footnote:{sections:[{anchor:'scope',value:{punctuation:'',spacing:'space',tabMm:7.5}}]},endnote:{sections:[]}})}];
 f.d.BookmarksManager.GetBookmarkByName=()=>[{GetParagraph:()=>({})}];f.d.SectionsInfo.GetSectPrByElement=()=>f.d.GetCurrentSectionPr();
 await f.apply({applyToAll:false});assert.equal(a.text(),'#\tLinked text');assert.equal(b.text(),'# Other');
});
test('custom marker remains intact; repeated punctuation changes do not duplicate the separator',async()=>{
 const f=fixture(),a=f.note(['. ','Text'],'unused','†‡');await f.apply({punctuation:')'});assert.equal(a.text(),'†‡)\tText');await f.apply({punctuation:'-'});assert.equal(a.text(),'†‡-\tText');await f.apply({punctuation:'',spacing:'none'});assert.equal(a.text(),'†‡Text');
});
test('a leading text hyphen without separating whitespace remains part of the note',async()=>{
 const f=fixture(),a=f.note(['-item']);await f.apply();assert.equal(a.text(),'#\t-item');
});
test('imported customMarkFollows uses the literal marker after the body reference',async()=>{
 const f=fixture(),a=f.note([' ','Text'],undefined,'†‡'),bodyRun={Content:[{GetCodePoint:()=>8224},{GetCodePoint:()=>8225}]};
 const ref={CustomMark:true};ref.Run={GetParagraph:()=>({CheckRunContent(fn){if(!fn({Content:[ref]},0,1))fn(bodyRun,0,2);}})};a.n.GetRef=()=>ref;
 await f.apply();assert.equal(a.text(),'†‡\tText');
});
test('locked notes cannot be changed or start a partial history action',async()=>{
 const f=fixture(),a=f.note();f.setLocked(true);assert.equal(await f.apply(),false);assert.equal(a.text(),'# Linked text');assert.equal(f.actions(),0);
});
test('endnote Apply leaves footnotes intact',async()=>{
 const f=fixture(),foot=f.note(),end=f.note();f.notes.pop();f.endnotes.push(end.n);end.runs[0].Content[0].Type=74;
 await f.d.ApplyLocalNoteSettings({endnote:{format:0,start:1,restart:0,position:0,punctuation:'.',spacing:'tab',tabMm:9,applyToAll:true}},'endnote',false);
 assert.equal(foot.text(),'# Linked text');assert.equal(end.runs[1].Content.length,0);assert.equal(end.runs[0].Content[1].GetCodePoint(),46);assert.equal(end.runs[0].Content[2].Type,21);
});
test('an unidentified mark aborts before touching any existing note',async()=>{
 const f=fixture(),a=f.note(),b=f.note();b.runs[0].Content=[];
 await assert.rejects(f.apply(),error=>pt[error.message]===pt['engine.notes.unidentifiedMark']);assert.equal(a.text(),'# Linked text');assert.equal(f.actions(),0);
});

test('endnote Apply acquires the section, custom property and paragraph locks together', async () => {
 const f = fixture(), end = f.note();
 f.notes.pop(); f.endnotes.push(end.n); end.runs[0].Content[0].Type = 74;
 const checks = [];
 f.d.IsSelectionLocked = (type, additional, fast, ignore, callback) => {
  checks.push({type, additional});
  // The first successful request sets the global lock pending coeditor approval.
  callback(checks.length > 1);
 };
 const applied = await f.d.ApplyLocalNoteSettings({endnote:{format:0,start:1,restart:0,position:0,punctuation:'',spacing:'tab',tabMm:9,applyToAll:true}},'endnote',false);
 assert.equal(applied, true);
 assert.equal(checks.length, 1);
 assert.equal(checks[0].type, 12);
 const [types, paragraphs] = checks[0].additional;
 assert.equal(types.Type, 6);
 assert.deepEqual(Array.from(types.Types), [81]);
 assert.equal(paragraphs.Type, 5);
 assert.equal(paragraphs.Elements[0], end.p);
 assert.equal(end.runs[0].Content[1].Type, 21);
});

test('a rejected server lock leaves the note and its history unchanged', async () => {
 const f = fixture(), note = f.note();
 let reply;
 f.d.IsSelectionLocked = (type, additional, fast, ignore, callback) => {reply = callback; return false;};
 const pending = f.apply();
 assert.equal(f.actions(),0);
 assert.equal(note.text(),'# Linked text');
 assert.equal(typeof reply,'function');
 reply(true);
 assert.equal(await pending,false);
 assert.equal(f.actions(),0);
});

test('a granted note lock uses the latest separator settings from the other editor', async () => {
 const f = fixture();
 const old = {version:1,footnote:{sections:[]},endnote:{sections:[]}};
 const newer = {...old,endnote:{sections:[],document:{punctuation:')',spacing:'tab',tabMm:12}}};
 let state = old, reply;
 f.d.CustomProperties.getAllProperties = () => [{name:'ONLYOFFICE.LocalNoteSeparators.v1',asc_getValue:()=>JSON.stringify(state)}];
 f.d.CustomProperties.AddProperty = (name,type,value) => {state = JSON.parse(value);};
 f.d.CollaborativeEditing = {
  Have_OtherChanges: () => state === old,
  Apply_Changes: callback => {state = newer; callback();},
 };
 f.d.IsSelectionLocked = (type,additional,fast,ignore,callback) => {reply = callback; return false;};
 const pending = f.apply();
 assert.equal(f.actions(),0);
 reply(false);
 assert.equal(await pending,true);
 assert.deepEqual(state.endnote,newer.endnote);
 assert.equal(state.footnote.document.spacing,'tab');
 assert.equal(f.actions(),1);
});

test('numbering-only Apply on 250 notes leaves separators untouched and uses one native action/recalculation',async()=>{
 const f=fixture(),notes=Array.from({length:250},()=>f.note()),before=notes.map(note=>note.text());
 const count={inspections:0,removes:0,inserts:0,catalogs:0,metadata:0,reads:0,native:0,recalc:0,finalize:0};
 for(const note of notes){const inspect=note.p.CheckRunContent;note.p.CheckRunContent=function(...args){count.inspections++;return inspect.apply(this,args);};for(const run of note.runs)for(const [method,key] of [['RemoveFromContent','removes'],['AddToContent','inserts']]){const original=run[method];run[method]=function(...args){count[key]++;return original.apply(this,args);};}}
 f.d.GetFootnotesList=()=>{count.catalogs++;return f.notes;};f.d.CustomProperties.getAllProperties=()=>{count.reads++;return [];};f.d.CustomProperties.AddProperty=()=>count.metadata++;
 f.d.private_SetFootnotePr=()=>count.native++;f.d.Recalculate=()=>count.recalc++;f.d.FinalizeAction=()=>count.finalize++;
 assert.equal(await f.apply({start:2,spacing:'space',tabMm:7.5}),true);
 assert.deepEqual(count,{inspections:500,removes:0,inserts:0,catalogs:2,metadata:0,reads:2,native:1,recalc:1,finalize:1});
 assert.equal(f.actions(),1);assert.deepEqual(notes.map(note=>note.text()),before);
});

test('changed punctuation, spacing and tab position still rewrite separators and preserve custom marks and note text',async()=>{
 for(const patch of [{punctuation:'.',spacing:'space',tabMm:7.5},{spacing:'none',tabMm:7.5},{spacing:'tab',tabMm:9},{spacing:'space',tabMm:8}]){
  const f=fixture(),note=f.note([' ','Body'],undefined,'†‡');let removes=0,writes=0;
  for(const run of note.runs){const remove=run.RemoveFromContent;run.RemoveFromContent=function(...args){removes++;return remove.apply(this,args);};}
  f.d.CustomProperties.AddProperty=()=>writes++;
  assert.equal(await f.apply(patch),true);assert.equal(removes,patch.spacing==='space' && !patch.punctuation ? 0 : 1);assert.equal(writes,1);
  assert.ok(note.text().startsWith('†‡'));assert.ok(note.text().endsWith('Body'));assert.equal(f.actions(),1);
 }
});

test('a peer separator change during numbering-only lock acquisition requires new paragraph validation before any action',async()=>{
 const f=fixture(),note=f.note();let reply;
 const initial={version:1,footnote:{sections:[]},endnote:{sections:[]}};let state=initial;
 f.d.CustomProperties.getAllProperties=()=>[{name:'ONLYOFFICE.LocalNoteSeparators.v1',asc_getValue:()=>JSON.stringify(state)}];
 f.d.IsSelectionLocked=(type,additional,fast,ignore,callback)=>{reply=callback;};
 f.d.CollaborativeEditing={Have_OtherChanges:()=>true,Apply_Changes:callback=>{note.runs[1].Content.unshift({Type:1,GetCodePoint:()=>46});state={...initial,footnote:{sections:[],document:{punctuation:'.',spacing:'space',tabMm:7.5}}};callback();}};
 const pending=f.apply({start:2,spacing:'space',tabMm:7.5});reply(false);
 assert.equal(await pending,false);assert.equal(f.actions(),0);assert.equal(state.footnote.document.punctuation,'.');
});

test('all-section Apply unifies another section when the current saved separator already matches',async()=>{
 const f=fixture(),requested={punctuation:'.',spacing:'space',tabMm:7.5};
 const a=f.note(['. ','Current']),b=f.note(['\t','Other'],f.other,'†');let writes=0,lockedParagraphs;
 let state={version:1,footnote:{document:requested,sections:[{anchor:'other',value:{punctuation:'',spacing:'tab',tabMm:8}}]},endnote:{sections:[]}};
 f.d.CustomProperties.getAllProperties=()=>[{name:'ONLYOFFICE.LocalNoteSeparators.v1',asc_getValue:()=>JSON.stringify(state)}];
 f.d.CustomProperties.AddProperty=(name,type,value)=>{writes++;state=JSON.parse(value);};
 f.d.BookmarksManager={GetBookmarkByName:()=>[{GetParagraph:()=>({section:f.other})}]};f.d.SectionsInfo={GetSectPrByElement:paragraph=>paragraph.section};
 f.d.IsSelectionLocked=(type,additional,fast,ignore,callback)=>{lockedParagraphs=additional.find(item=>item.Elements)?.Elements;callback(false);};
 for(const run of a.runs){run.RemoveFromContent=run.AddToContent=()=>assert.fail('matching note must not be rewritten');}
 assert.equal(await f.apply({...requested,start:2}),true);
 assert.equal(b.text(),'†. Other');assert.equal(a.text(),'#. Current');assert.equal(writes,1);
 assert.deepEqual(state.footnote,{document:requested,sections:[]});
 assert.equal(lockedParagraphs.length,1);assert.equal(lockedParagraphs[0],b.p);assert.equal(f.actions(),1);
});

test('Apply default normalizes imported punctuation and tab without a saved property',async()=>{
 const f=fixture(),note=f.note(['.','\t','Body']);let writes=0,state;
 f.d.CustomProperties.AddProperty=(name,type,value)=>{writes++;state=JSON.parse(value);};
 assert.equal(await f.apply({spacing:'space',tabMm:7.5}),true);
 assert.equal(note.text(),'# Body');assert.equal(writes,1);
 assert.deepEqual(state.footnote,{document:{punctuation:'',spacing:'space',tabMm:7.5},sections:[]});
 assert.equal(f.actions(),1);
});

test('matching native tabs and saved state cause no paragraph lock, rewrite or property write',async()=>{
 const f=fixture(),requested={punctuation:'.',spacing:'tab',tabMm:8};
 const note=f.note(['.','\t','Body']);note.p.tabs={Tabs:[{Value:0,Pos:8},{Value:0,Pos:40}]};
 f.d.CustomProperties.getAllProperties=()=>[{name:'ONLYOFFICE.LocalNoteSeparators.v1',asc_getValue:()=>JSON.stringify({version:1,footnote:{document:requested,sections:[]},endnote:{sections:[]}})}];
 f.d.CustomProperties.AddProperty=()=>assert.fail('matching state must not be written');
 for(const run of note.runs)run.RemoveFromContent=run.AddToContent=()=>assert.fail('matching native tab must not be rewritten');
 f.d.IsSelectionLocked=(type,additional,fast,ignore,callback)=>{assert.equal(additional.some(item=>item.Elements),false);callback(false);};
 assert.equal(await f.apply(requested),true);assert.equal(note.text(),'#.\tBody');
});

test('the notes SDK patch embeds the exact maintained engine companion',async()=>{
 const patch=await readFile(new URL('../extensions/notes/sdkjs.patch',import.meta.url),'utf8');
 const embedded=patch.slice(patch.indexOf('+/* Maintained SDK')).split('\n--- a/')[0].split('\n').filter(line=>line.startsWith('+')).map(line=>line.slice(1)).join('\n')+'\n';
 assert.equal(embedded,engine);
});

for(const applyToAll of [true,false]) test('fresh default numbering Apply writes no metadata or anchor with scope '+(applyToAll?'document':'section'),async()=>{
 const f=fixture(),note=f.note();let native=0;
 f.d.CustomProperties.AddProperty=()=>assert.fail('effective default must not be persisted');
 f.d.SectionsInfo={GetFirstParagraph:()=>assert.fail('no anchor should be requested'),Find:()=>0};
 f.d.BookmarksManager={GetNewBookmarkId:()=>assert.fail('no bookmark should be created')};
 f.d.IsSelectionLocked=(type,additional,fast,ignore,callback)=>{assert.equal(additional.some(item=>item.Elements),false);callback(false);};
 f.d.private_SetFootnotePr=()=>native++;
 assert.equal(await f.apply({applyToAll,start:2,spacing:'space',tabMm:7.5}),true);
 assert.equal(native,1);assert.equal(f.actions(),1);assert.equal(note.text(),'# Linked text');
});

test('an unidentifiable custom mark permits equal-separator numbering but rejects a separator change atomically',async()=>{
 for(const changed of [false,true]){
  const f=fixture(),note=f.note([' ','Body'],undefined,'†');let native=0,writes=0;
  note.n.GetRef=()=>({CustomMark:'‡'});
  f.d.private_SetFootnotePr=()=>native++;f.d.CustomProperties.AddProperty=()=>writes++;
  const before=note.text(),operation=()=>f.apply({start:2,spacing:'space',tabMm:7.5,punctuation:changed?'.':''});
  if(changed){await assert.rejects(operation,error=>pt[error.message]===pt['engine.notes.unidentifiedMark']);assert.equal(native,0);assert.equal(writes,0);assert.equal(f.actions(),0);}
  else {assert.equal(await operation(),true);assert.equal(native,1);assert.equal(writes,0);assert.equal(f.actions(),1);}
  assert.equal(note.text(),before);
 }
});

test('requested punctuation without spacing recognizes the existing leading punctuation instead of duplicating it',async()=>{
 const f=fixture(),note=f.note(['.Body']);let writes=0;
 f.d.CustomProperties.AddProperty=()=>writes++;
 assert.equal(await f.apply({punctuation:'.',spacing:'none',tabMm:7.5}),true);
 assert.equal(note.text(),'#.Body');assert.equal(writes,1);
 assert.equal(await f.apply({punctuation:'.',spacing:'none',tabMm:7.5}),true);
 assert.equal(note.text(),'#.Body');
});
