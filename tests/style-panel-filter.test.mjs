import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import {transformSync} from '../extensions/style-editor/ui/node_modules/esbuild/lib/main.js';
import {createOrganizationStore} from '../extensions/style-editor/ui/src/panel-organization-storage.js';
import * as model from '../extensions/style-editor/ui/src/panel-model.js';
import {defaultOrganization, displayStyles, organizationLimit, parseOrganization, createGroup, moveStyle, reconcileOrganization, styleKey} from '../extensions/style-editor/ui/src/panel-organization.js';
import {readStyleData} from '../extensions/style-editor/ui/src/read-style-data.js';

const root = new URL('../', import.meta.url);
const commands = await readFile(new URL('extensions/style-editor/plugin/panel-commands.js', root), 'utf8');
const styles = [
  {id:'a', name:'Heading 1', type:'paragraph', custom:false},
  {id:'b', name:'Heading 2', type:'paragraph', custom:false},
  {id:'c', name:'Quote', type:'paragraph', custom:true},
  {id:'d', name:'Tabela', type:'paragraph', custom:true},
  {id:'e', name:'Sem uso', type:'paragraph', custom:true},
  {id:'f', name:'Plain Table 4', type:'table', custom:null},
  {id:'g', name:'Oculto', type:'paragraph', custom:true, hidden:true},
];
const usage = {used:['a','d','f'], unknownTypes:[]};
const names = items => items.map(s => s.name);
const shown = result => result.list.length ? result.list : result.groups.flatMap(g => g.styles);

// Load native model code, without a browser, layout, server, or Builder action.
const nativeSources = Object.fromEntries(await Promise.all([
  ['styles','word/Editor/Styles.js'], ['defaults','word/Editor/Styles/default-styles.js'],
  ['spacing','word/Editor/Styles/para-spacing.js'], ['features','common/FontFeatures.js'],
  ['document','word/Editor/Document.js'], ['paragraph','word/Editor/Paragraph.js'],
  ['table','word/Editor/Table.js'], ['content','word/Editor/DocumentContent.js'],
  ['run','word/Editor/Run.js'], ['builder','word/apiBuilder.js'],
  ['numbering','word/Editor/Numbering/Numbering.js'], ['abstract','word/Editor/Numbering/AbstractNum.js'],
  ['history','word/Editor/History.js'], ['common','common/editorscommon.js'],
  ['paragraphChanges','word/Editor/ParagraphChanges.js'], ['historyCommon','common/HistoryCommon.js'],
].map(async ([name,path]) => [name, await readFile(new URL('validation/sources/sdkjs/'+path, root),'utf8')])));

const panelSource = await readFile(new URL('extensions/style-editor/ui/src/StylePanel.jsx',root),'utf8');
const panelScript = transformSync(panelSource.replace(/^import .*;\n/gm,''),{loader:'jsx',jsxFactory:'h',jsxFragment:'Fragment'}).code;

test('pure filters preserve catalog order, exclude unknowns and hidden styles, and never change input', () => {
  const before = JSON.stringify({styles, usage});
  assert.deepEqual(names(model.filterPanelStyles(styles, 'used', usage)), ['Heading 1','Tabela','Plain Table 4']);
  assert.deepEqual(names(model.filterPanelStyles(styles, 'document', usage)), ['Quote','Tabela','Sem uso']);
  assert.deepEqual(names(model.filterPanelStyles(styles, 'all', usage)), names(styles.slice(0,-1)));
  assert.deepEqual(model.filterPanelStyles(styles, 'used', {used:[], unknownTypes:['paragraph']}), []);
  assert.equal(JSON.stringify({styles, usage}), before);
});

test('search runs inside each filter in both views, and empty catalog groups remain drop targets', () => {
  const organization = createGroup(defaultOrganization(), 'Destino vazio');
  for (const view of ['list','groups']) for (const mode of ['all','used','document']) {
    const filter = {mode, usage};
    assert.deepEqual(names(shown(displayStyles(styles, {...organization, view}, 'tabela', filter))), ['Tabela']);
    assert.deepEqual(names(shown(displayStyles(styles, {...organization, view}, 'heading 2', filter))), mode === 'all' ? ['Heading 2'] : []);
    assert.deepEqual(names(shown(displayStyles(styles, {...organization, view}, 'sem uso', filter))), mode === 'used' ? [] : ['Sem uso']);
  }
  const result = displayStyles(styles, organization, '', {mode:'used', usage});
  assert.ok(!result.groups.some(g => g.id === 'quotes'));
  assert.ok(result.groups.some(g => g.name === 'Destino vazio' && g.styles.length === 0));
  for(const mode of [undefined,'all','used','document']) assert.deepEqual(displayStyles(styles, organization, 'inexistente', {mode, usage}).groups, [], 'search hides even truly empty groups');
});

test('all sorts and per-group orders equal the full view restricted to visible ids; switching is read-only', () => {
  let organization = createGroup(defaultOrganization(), 'Destino vazio');
  organization = moveStyle(organization, styles, styleKey(styles[1]), 'headings', styleKey(styles[0]), true);
  organization = {...organization, orders:{...organization.orders, _all:styles.toReversed().map(styleKey), _original:styles.toReversed().map(styleKey)}};
  const before = JSON.stringify(organization);
  for (const view of ['list','groups']) for (const sort of ['az','za','original','manual']) for (const mode of ['used','document','all']) {
    const state = {...organization, view, sort};
    const ids = new Set(model.filterPanelStyles(styles, mode, usage).map(s => s.id));
    assert.deepEqual(names(shown(displayStyles(styles, state, '', {mode, usage}))), names(shown(displayStyles(styles, state, '')).filter(s => ids.has(s.id))));
  }
  assert.equal(JSON.stringify(organization), before);
  assert.equal(reconcileOrganization(organization, styles, styles), organization);
  assert.ok(!Object.hasOwn(organization, 'filter'));
});

test('dragging visible styles with the full catalog retains hidden relative positions in list and groups', () => {
  const catalog = ['A','B','C','D','E'].map((name,i) => ({id:name, name, type:'paragraph', custom:true}));
  for (const view of ['list','groups']) {
    let organization = {...defaultOrganization(), view, sort:'manual', orders:{_all:catalog.map(styleKey), other:catalog.map(styleKey)}};
    const used = {used:['A','E']};
    assert.deepEqual(names(shown(displayStyles(catalog, organization, '', {mode:'used', usage:used}))), ['A','E']);
    organization = moveStyle(organization, catalog, styleKey(catalog[4]), view === 'list' ? '_all' : 'other', styleKey(catalog[0]), true);
    assert.deepEqual(names(shown(displayStyles(catalog, organization, ''))), ['E','A','B','C','D']);
    assert.deepEqual(names(shown(displayStyles(catalog, organization, '', {mode:'used', usage:used}))), ['E','A']);
    assert.deepEqual(organization.orders[view === 'list' ? '_all' : 'other'].filter(k => ![styleKey(catalog[0]),styleKey(catalog[4])].includes(k)), catalog.slice(1,4).map(styleKey));
  }
});

test('usage command is a separate read-only entry point', () => {
  const context = vm.createContext({});
  vm.runInContext(commands, context);
  assert.equal(typeof context.readPanelStyleUsage, 'function');
});

test('versioned SDK retains the version-pinned classification and traversal contracts', async () => {
  const installed=await readFile(new URL('validation/engine-built/sdk-all.js',root),'utf8');
  for(const signal of ['Is_DefaultStyleChanged','IsStylesUseInDocument','CheckAllRunContent','customStyle','GetDefaultParagraph','Get_Default_Table','AbstractNumByNsid','GetNumStyleLink','GetStyleLink','GetNsid'])assert.ok(installed.includes(signal),signal);
  const api=await readFile(new URL('validation/engine-built/sdk-all-min.js',root),'utf8');
  for(const signal of ['asc_IsStyleDefault','asc_IsDefaultStyleChanged'])assert.ok(api.includes(signal),signal);
  assert.match(installed,/\.prototype\.IsCustom=function\(\)\{return this\.Custom\}/);
  assert.match(installed,/\.prototype\.GetApi=function\(\)\{return this\.Api\}/);
  assert.match(installed,/function \w+\(\w+\)\{this\.Style=\w+\}/);
  assert.match(installed,/\.prototype\.SetCustom=function\([^)]*\)\{[^}]*this\.Custom=/);
  for(const signal of ['this.History=','this.Points[this.Index]','customStyle:'])assert.ok(installed.includes(signal),signal);
});
function nativeMethod(source, signature) {
  const start = source.indexOf(signature);
  assert.ok(start >= 0, signature);
  const open = source.indexOf('{', start);
  const indent = source.slice(source.lastIndexOf('\n',open)+1,open);
  const end = source.indexOf('\n'+indent+'}',open);
  assert.ok(end > open, signature);
  return source.slice(source.indexOf('function',start), end+indent.length+2);
}
function engine() {
  let nextId = 0;
  const registered = new Map();
  const history = {Points:[], Index:-1, TurnOffHistory:0,
    TurnOff(){this.TurnOffHistory++;}, TurnOn(){this.TurnOffHistory--;},
    Add(change){if(!this.TurnOffHistory && this.Index >= 0)this.Points[this.Index].Items.push(change);}};
  const tableId = {off:0, Add(object,id){if(!this.off)registered.set(id,object);}, TurnOff(){this.off++;}, TurnOn(){this.off--;}};
  const cx = {Asc:{linerule_Auto:1,c_oAscShdClear:0,c_oAscShdNil:1,c_oAscDropCap:{None:0},c_oAscTabType:{Center:1,Right:2},c_oAscTabLeader:{None:0},LigaturesType:{None:0},c_oAscShd:{Nil:1,Clear:0},c_oAscLineRule:{Auto:1},c_oAscBorderStyles:{None:0,Single:1}}, AscWord:{}, AscFonts:{}, AscFormat:{}, AscCommonWord:{},
    AscCommon:{History:history,g_oIdCounter:{Get_NewId:() => String(++nextId)},g_oTableId:tableId,CLock:function(){},
      IsEastAsianFont:()=>false,translateManager:{getValue:s=>s},align_Left:0,vaKSize:0.65}, editor:null};
  Object.assign(cx,{lcid_arSA:1025,lcid_enUS:1033,lcid_zhCN:2052});
  cx.window=cx;
  vm.createContext(cx);
  // Changes are not interpreted during fixture construction; install the actual
  // paragraph PStyle change below for the Undo assertion.
  const changes = [...nativeSources.styles.matchAll(/new (CChanges\w+)\(/g)].map(m=>m[1]);
  for (const name of changes) cx[name]=function(Class,Old,New){Object.assign(this,{Class,Old,New});};
  cx.CChangesStyleParaPr.prototype.Redo=function(){this.Class.ParaPr=this.New;};
  vm.runInContext(nativeSources.features, cx);
  vm.runInContext(nativeSources.spacing, cx);
  vm.runInContext(nativeSources.styles, cx);
  const fill = (...args) => ({args, createDuplicate(){return fill(...this.args);}, Is_Equal(other){return JSON.stringify(this.args)===JSON.stringify(other?.args);},IsIdentical(other){return this.Is_Equal(other);}});
  cx.AscCommonWord.CreateThemeUnifill=fill;
  cx.EThemeColor={themecolorText1:0,themecolorText2:1,themecolorBackground1:2,themecolorAccent1:3,themecolorAccent2:4,themecolorAccent3:5,themecolorAccent4:6,themecolorAccent5:7,themecolorAccent6:8,themecolorNone:9,themecolorHyperlink:10,themecolorFollowedHyperlink:11};
  vm.runInContext(nativeSources.defaults, cx);
  const styles = new cx.CStyles();
  const method = (file,signature) => vm.runInContext('('+nativeMethod(nativeSources[file],signature)+')',cx);
  cx.AscCommon.ExecuteNoHistory=method('common','function ExecuteNoHistory(');
  history.SavedIndex=null;history.ForceSave=false;history.Is_UserSaveMode=()=>false;
  history.Have_Changes=method('history','Have_Changes : function');
  const styleId = name => styles.GetStyleIdByName(name);
  const native = name => styles.Get(styleId(name));
  const container = Content => ({Content,
    GetAllParagraphs:method('content','CDocumentContent.prototype.GetAllParagraphs ='),
    GetAllTables:method('content','CDocumentContent.prototype.GetAllTables ='),
    CheckRunContent(fn){for(const item of this.Content)if(item.CheckRunContent(fn))return true;}});
  const run = (name,Content=[]) => ({Pr:{RStyle:name?styleId(name):undefined},Content,
    Get_RStyle:method('run','ParaRun.prototype.Get_RStyle ='), GetRStyle:method('run','ParaRun.prototype.GetRStyle ='),
    GetAllParagraphs:method('run','ParaRun.prototype.GetAllParagraphs ='),GetAllTables:method('run','ParaRun.prototype.GetAllTables ='),
    Get_CompiledPr(){return this.Pr;},GetElementsCount(){return this.Content.length;},GetElement(i){return this.Content[i];},CheckRunContent(fn){return fn(this);}});
  const paragraph = (name,Content=[run()]) => ({Pr:{PStyle:name?styleId(name):undefined},Content,
    Style_Get:method('paragraph','Paragraph.prototype.Style_Get ='),GetParagraphStyle:method('paragraph','Paragraph.prototype.GetParagraphStyle ='),
    GetAllParagraphs:method('paragraph','Paragraph.prototype.GetAllParagraphs ='),GetAllTables:method('paragraph','Paragraph.prototype.GetAllTables ='),
    GetNumPr:method('paragraph','Paragraph.prototype.GetNumPr ='),
    Get_CompiledPr2(){return {ParaPr:{NumPr:this.Pr.NumPr ?? native(this.Pr.PStyle ? styles.Get(this.Pr.PStyle).GetName() : 'Normal').ParaPr.NumPr}};},
    CheckRunContent(fn){for(const item of this.Content)if(item.CheckRunContent(fn))return true;}});
  const table = (name,Content=[paragraph('Tabela')]) => {
    const cell={Content:container(Content),GetContent(){return this.Content;}};
    const row={Get_CellsCount:()=>1,Get_Cell:()=>cell,GetCellsCount:()=>1,GetCell:()=>cell};
    return {Content:[row],TableStyle:name?styleId(name):undefined,
      Get_TableStyle:method('table','CTable.prototype.Get_TableStyle ='),GetTableStyle:method('table','CTable.prototype.GetTableStyle ='),
      GetAllParagraphs:method('table','CTable.prototype.GetAllParagraphs ='),GetAllTables:method('table','CTable.prototype.GetAllTables ='),GetNestedTables:method('table','CTable.prototype.GetNestedTables ='),
      GetRowsCount:()=>1,GetRow:()=>row,CheckRunContent:fn=>cell.Content.CheckRunContent(fn)};
  };
  const doc={...container([]),Styles:styles,SectionsInfo:container([]),Footnotes:container([]),Endnotes:container([]),
    GetAllParagraphs:method('document','CDocument.prototype.GetAllParagraphs ='),GetAllTables:method('document','CDocument.prototype.GetAllTables ='),CheckAllRunContent:method('document','CDocument.prototype.CheckAllRunContent ='),
    GetStyles:()=>styles,Get_Styles:()=>styles,IsViewModeInReview:()=>false,IsDocumentEditor:()=>true,
    GetApi:()=>editor, GetNumbering:()=>numbering};
  const editor={asc_IsStyleDefault:name=>styles.IsStyleDefaultByName(name),asc_IsDefaultStyleChanged:name=>styles.Is_DefaultStyleChanged(name)};
  history.Document=doc;
  const numbering={Num:{},AbstractNum:{},GetNum:method('numbering','CNumbering.prototype.GetNum =')};
  const abstract = (StyleLink,NumStyleLink) => ({StyleLink,NumStyleLink,
    GetStyleLink:method('abstract','CAbstractNum.prototype.GetStyleLink ='),GetNumStyleLink:method('abstract','CAbstractNum.prototype.GetNumStyleLink ='),
    GetNsid:()=>null});
  cx.ApiTextPr=method('builder','function ApiTextPr(');
  cx.private_GetHps=method('builder','function private_GetHps(');
  cx.private_GetLogicDocument=()=>doc;
  cx.ApiTextPr.prototype.SetFontSize=method('builder','ApiTextPr.prototype.SetFontSize =');
  cx.ApiTextPr.prototype.private_OnChange=method('builder','ApiTextPr.prototype.private_OnChange =');
  cx.ApiTextPr.prototype.GetFontFamily=()=>null;
  const wrap = style => ({Style:style,
    GetName:()=>style.GetName(),GetType:()=>({1:'paragraph',2:'numbering',3:'table',4:'run'})[style.Type],
    // JSON/layout adapters are intentionally minimal: classification is native.
    ToJSON:()=>JSON.stringify({styleId:style.Id,basedOn:style.BasedOn,link:style.Link,customStyle:style.Custom,hidden:style.hidden,rPr:{sz:style.TextPr.FontSize*2},pPr:{}}),
    GetTextPr:method('builder','ApiStyle.prototype.GetTextPr ='),OnChangeTextPr:method('builder','ApiStyle.prototype.OnChangeTextPr ='),
    GetParaPr:()=>({GetNumPr:()=>null})});
  cx.ApiStyle=function(style){return wrap(style);};cx.GetStringParameter=(value,fallback)=>value??fallback;
  const document={Document:doc,CreateStyle:method('builder','ApiDocument.prototype.CreateStyle ='),
    GetAllStyles:method('builder','ApiDocument.prototype.GetAllStyles ='),GetStyle:name=>wrap(native(name)),
    GetDefaultTextPr:()=>({ToJSON:()=>'{"sz":24}'}),GetDefaultParaPr:()=>({ToJSON:()=>'{}'}),GetCurrentParagraph:()=>null};
  cx.api={GetDocument:()=>document};
  vm.runInContext(commands,cx);
  const host={AscBuilder:{Word:{Api:cx.api}},Asc:{plugin:{callCommand(){throw Error('Read entered a Builder action');}}}};
  const catalog=()=>readStyleData(host,cx.readPanelStyles);
  const usage=()=>readStyleData(host,cx.readPanelStyleUsage);
  return {cx,styles,history,registered,doc,document,paragraph,run,table,container,styleId,native,numbering,abstract,catalog,usage,method};
}

test('native model fixture initializes the installed version catalogs', () => {
  const f = engine();
  assert.ok(f.styles.GetStyleIdByName('Heading 1'));
});

for(const role of ['TOCHeading','TOF'])test(`fresh native ${role} role is not classified as a user style`, () => {
  const f=engine(),id=f.styles.Default[role];
  const style=f.catalog().styles.find(s=>s.id===id);
  assert.ok(style,role);
  assert.notEqual(style.custom,true,role);
});

test('document filter excludes every engine built-in role in a fresh document', () => {
  const f=engine(),roles=new Set(Object.values(f.styles.Default).flat());
  const filtered=model.filterPanelStyles(f.catalog().styles,'document');
  assert.deepEqual(filtered.filter(s=>roles.has(s.id)).map(s=>s.id),[]);
});

function fixture() {
  const f=engine();
  for(const [name,type] of [['Fictício usado','paragraph'],['Fictício sem uso','paragraph'],['Tabela','paragraph'],['Caractere fictício','run'],['Base apenas','paragraph'],['Lista fictícia','numbering']])f.document.CreateStyle(name,type);
  f.native('Fictício usado').SetBasedOn(f.styleId('Base apenas'));
  f.document.GetStyle('Quote').GetTextPr().SetFontSize(31);
  f.native('Fictício sem uso').SetLink(f.styleId('Caractere fictício'));
  f.doc.Content=[f.paragraph('Heading 1'),f.paragraph('Fictício usado',[f.run('Caractere fictício')]),f.paragraph(),f.table('Plain Table 4'),f.table()];
  f.doc.SectionsInfo=f.container([f.paragraph('Header')]);
  f.doc.Footnotes=f.container([f.paragraph('footnote text')]);
  f.doc.Endnotes=f.container([f.paragraph('endnote text')]);
  return f;
}
test('native catalog and usage classify defaults, Builder-created custom styles, tables, runs and notes exactly', () => {
  const f=fixture(),data=f.catalog(),usage=f.usage();
  assert.ok(!data.error);
  assert.deepEqual(names(model.filterPanelStyles(data.styles,'used',usage)).sort(), ['Caractere fictício','endnote text','Fictício usado','footnote text','Header','Heading 1','Normal','Normal Table','Plain Table 4','Tabela'].sort());
  assert.deepEqual(names(model.filterPanelStyles(data.styles,'document',usage)).sort(), ['Base apenas','Caractere fictício','Fictício sem uso','Fictício usado','Lista fictícia','Quote','Quote Char','Tabela'].sort());
  assert.deepEqual(names(model.filterPanelStyles(data.styles,'all',usage)),Array.from(f.document.GetAllStyles()).filter(s=>JSON.parse(s.ToJSON()).hidden!==true).map(s=>s.GetName()));
  for(const name of ['Heading 1','Heading 2'])assert.equal(data.styles.find(s=>s.name===name).custom,false);
  assert.equal(f.native('Fictício usado').IsCustom(),false,'Builder CreateStyle does not set Custom');
  assert.equal(data.styles.find(s=>s.name==='Plain Table 4').custom,null);
  assert.ok(!usage.used.includes(f.styleId('Base apenas')));
  assert.ok(!usage.used.includes(f.styleId('Heading 1 Char')));
  assert.ok(!usage.used.includes(f.styleId('Default Paragraph Font')));
});

test('native catalog snapshots can search every filter and view without further engine calls', () => {
  const f=fixture(),styles=model.panelStyles(f.catalog()),usage=f.usage();
  f.document.GetAllStyles=()=>{throw Error('Filter switching requested the engine');};
  f.doc.GetAllParagraphs=()=>{throw Error('Filter switching requested usage');};
  for(const view of ['list','groups'])for(const mode of ['used','document','all']) {
    const organization={...defaultOrganization(),view};
    assert.deepEqual(names(shown(displayStyles(styles,organization,'tabela',{mode,usage}))),['Tabela']);
    assert.deepEqual(names(shown(displayStyles(styles,organization,'heading 2',{mode,usage}))),mode==='all'?['Heading 2','Heading 2 Char']:[]);
    assert.deepEqual(names(shown(displayStyles(styles,organization,'fictício sem uso',{mode,usage}))),mode==='used'?[]:['Fictício sem uso']);
  }
});

test('readers preserve native modified status, history, registered ids and document definitions', () => {
  const f=fixture();
  const state=()=>JSON.stringify({points:f.history.Points,index:f.history.Index,modified:f.history.Have_Changes(),off:f.history.TurnOffHistory,
    ids:[...f.registered.keys()],styles:Object.values(f.styles.Style).map(s=>[s.Id,s.BasedOn,s.Next,s.Link,s.Custom,s.hidden,s.TextPr,s.ParaPr])});
  for(const dirty of [false,true]) {
    f.history.Index=dirty?0:-1;f.history.Points=dirty?[{Items:[]}]:[];
    const before=state();
    for(let i=0;i<3;i++){f.catalog();f.usage();}
    assert.equal(state(),before);
  }
  const scan=f.doc.GetAllParagraphs;
  f.doc.GetAllParagraphs=()=>{throw Error('Catalog read must not scan usage');};
  assert.ok(f.catalog().styles.length>100);
  f.doc.GetAllParagraphs=scan;
  f.document.GetAllStyles=()=>{throw Error('Usage read must not serialize the catalog');};
  assert.ok(f.usage().used.length>0);
});

test('customStyle wins, unflagged Builder tables stay unknown, and hidden styles stay excluded in every mode', () => {
  const f=fixture();
  f.native('Plain Table 4').SetCustom(true);
  f.styles.Get(f.styles.Default.TOCHeading).SetCustom(true);
  f.document.CreateStyle('Tabela sem flag','table');
  f.native('Fictício usado').SetHidden(true);
  const data=f.catalog(),usage=f.usage();
  assert.equal(data.styles.find(s=>s.name==='Plain Table 4').custom,true);
  assert.ok(model.filterPanelStyles(data.styles,'document',usage).some(s=>s.id===f.styles.Default.TOCHeading && s.custom===true));
  assert.equal(data.styles.find(s=>s.name==='Tabela sem flag').custom,null);
  assert.equal(data.styles.find(s=>s.name==='No List').custom,false);
  for(const mode of ['all','used','document'])assert.ok(!names(model.filterPanelStyles(data.styles,mode,usage)).includes('Fictício usado'));
});

test('numbering usage follows direct and inherited effective NumPr, preserving both abstract links', () => {
  const f=fixture();
  f.document.CreateStyle('Lista por link','numbering');
  f.document.CreateStyle('Lista sem uso','numbering');
  const id=f.styleId('Lista fictícia'),linked=f.styleId('Lista por link');
  f.numbering.Num.first={AbstractNumId:'abstract-first'};
  f.numbering.Num.second={AbstractNumId:'abstract-second'};
  f.numbering.AbstractNum['abstract-first']=f.abstract(id,linked);
  f.numbering.AbstractNum['abstract-second']=f.abstract(linked);
  f.native('Lista por link').ParaPr.NumPr=new f.cx.CNumPr('second',0);
  const paragraph=f.paragraph();paragraph.Pr.NumPr=new f.cx.CNumPr('first',0);
  f.doc.Content=[paragraph];
  assert.deepEqual(f.usage().used.filter(value=>[id,linked].includes(value)).sort(),[id,linked].sort());
  assert.deepEqual(f.usage().unknownTypes,[]);
  f.native('Fictício usado').ParaPr.NumPr=paragraph.Pr.NumPr;
  f.doc.Content=[f.paragraph('Fictício usado')];
  assert.ok(f.usage().used.includes(id),'GetNumPr resolves numbering inherited from the paragraph style');
  f.doc.Content=[f.paragraph()];
  assert.ok(!f.usage().used.includes(id),'Unused numbering definitions do not count');
  paragraph.Pr.NumPr=new f.cx.CNumPr('missing',0);f.doc.Content=[paragraph];
  assert.deepEqual(f.usage().unknownTypes,['numbering']);
  assert.ok(!f.usage().used.includes(id));
  f.numbering.Num.invalid={AbstractNumId:'invalid'};
  f.numbering.AbstractNum.invalid=f.abstract(f.styleId('Quote'));
  paragraph.Pr.NumPr=new f.cx.CNumPr('invalid',0);
  assert.deepEqual(f.usage().unknownTypes,['numbering']);
  assert.ok(!f.usage().used.includes(f.styleId('Quote')),'A malformed numbering link does not apply a paragraph style');
});

test('numbering NSID aliases and cycles terminate while keeping positively resolved style links', () => {
  const f=fixture(),id=f.styleId('Lista fictícia');
  f.numbering.Num.first={AbstractNumId:'first'};
  f.numbering.AbstractNum.first=f.abstract();f.numbering.AbstractNum.first.GetNsid=()=>42;
  f.numbering.AbstractNumByNsid={42:f.abstract(id)};
  f.native('Lista fictícia').ParaPr.NumPr=new f.cx.CNumPr('first',0);
  const p=f.paragraph();p.Pr.NumPr=new f.cx.CNumPr('first',0);f.doc.Content=[p];
  assert.ok(f.usage().used.includes(id));
  assert.deepEqual(f.usage().unknownTypes,[]);
});

test('native traversal includes nested tables, controls, shape text, headers, footers and both note kinds', () => {
  const f=fixture();
  for(const name of ['Aninhada','Controle','Caixa','Rodapé'])f.document.CreateStyle(name,'paragraph');
  const shape=f.container([f.paragraph('Caixa')]);
  const drawing={Type:99,IsDrawing:()=>true,GetAllParagraphs:(props,out)=>shape.GetAllParagraphs(props,out),GetAllTables:(props,out)=>shape.GetAllTables(props,out),CheckRunContent:fn=>shape.CheckRunContent(fn)};
  f.cx.para_Drawing=99;
  f.doc.Content.push(f.table('Table Grid',[f.table('Plain Table 1',[f.paragraph('Aninhada')])]),f.container([f.paragraph('Controle')]),f.paragraph('Normal',[f.run(null,[drawing])]));
  f.doc.SectionsInfo.Content.push(f.paragraph('Rodapé'));
  const namesUsed=f.usage().used.map(id=>f.styles.Get(id).GetName());
  for(const name of ['Aninhada','Controle','Caixa','Rodapé','Table Grid','Plain Table 1','Header','footnote text','endnote text'])assert.ok(namesUsed.includes(name),name);
});

test('usage refresh after a native paragraph style change and its native property Undo/Redo', () => {
  const f=fixture(),p=f.doc.Content[0];
  // Layout/revision hooks are outside this model harness; the setter and change
  // reversal below are the native engine methods, not a simulated inverse.
  for(const name of ['private_AddPrChange','RecalcCompiledPr','private_UpdateTrackRevisionOnChangeParaPr','private_RefreshNumbering','UpdateOutline','Recalc_RunsCompiledPr'])p[name]=()=>{};
  f.cx.CChangesParagraphPStyle=function(Class,Old,New){Object.assign(this,{Class,Old,New});};
  f.cx.CChangesParagraphPStyle.prototype.private_SetValue=f.method('paragraphChanges','CChangesParagraphPStyle.prototype.private_SetValue =');
  f.cx.CChangesParagraphPStyle.prototype.Undo=f.method('historyCommon','CChangesBaseProperty.prototype.Undo =');
  f.cx.CChangesParagraphPStyle.prototype.Redo=f.method('historyCommon','CChangesBaseProperty.prototype.Redo =');
  f.cx.private_ParagraphChangesOnSetValue=()=>{};
  const set=f.method('paragraph','Paragraph.prototype.SetPStyle =');
  f.history.Index=0;f.history.Points=[{Items:[]}];
  const before=f.usage();
  set.call(p,f.styleId('Heading 2'));
  assert.ok(f.usage().used.includes(f.styleId('Heading 2')));
  assert.ok(!f.usage().used.includes(f.styleId('Heading 1')));
  assert.equal(f.history.Points[0].Items.length,1);
  const change=f.history.Points[0].Items[0];change.Undo();
  assert.deepEqual(f.usage(),before);
  change.Redo();
  assert.ok(f.usage().used.includes(f.styleId('Heading 2')));
});

test('a foreign DOCX definition of Normal/Heading 1 follows the native restore comparison', async t => {
  const directory=await mkdtemp(join(tmpdir(),'style-panel-filter-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const path=join(directory,'padroes-outro-editor.docx');
  // A minimal, fictitious OOXML package; real editor import is checked separately.
  execFileSync('python3',['-c',`import sys,zipfile
with zipfile.ZipFile(sys.argv[1],'w',zipfile.ZIP_DEFLATED) as z:
 z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>')
 z.writestr('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
 z.writestr('word/_rels/document.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>')
 z.writestr('word/styles.xml','<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:sz w:val="26"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="Heading 1"/><w:basedOn w:val="Normal"/><w:rPr><w:sz w:val="46"/></w:rPr></w:style></w:styles>')
 z.writestr('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Documento inteiramente fictício</w:t></w:r></w:p><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Título fictício</w:t></w:r></w:p><w:sectPr/></w:body></w:document>')`,path]);
  const f=fixture();
  // Feed the same differing definitions to the native model. DOCX conversion /
  // reopening in the running editor is deliberately not claimed by this test.
  for(const [name,size] of [['Normal',26],['Heading 1',46]])f.document.GetStyle(name).GetTextPr().SetFontSize(size);
  const result=f.catalog();
  for(const name of ['Normal','Heading 1'])assert.equal(result.styles.find(s=>s.name===name).custom,true);
  assert.ok((await readFile(path)).length>1000);
});

test('single on-demand usage scan benchmark: 2,000+ paragraphs, 20+ tables, headers/footers and notes', async t => {
  const f=fixture();
  f.doc.Content=Array.from({length:2000},(_,i)=>f.paragraph(i%2?'Fictício usado':'Heading 1'));
  for(let i=0;i<20;i++)f.doc.Content.push(f.table(i%2?'Plain Table 4':null));
  f.doc.SectionsInfo.Content.push(f.paragraph('Normal'));
  const count=f.doc.GetAllParagraphs().length,tables=f.doc.GetAllTables().length;
  assert.ok(count>=2000);assert.ok(tables>=20);
  const calls={paragraphs:0,tables:0,runs:0};
  for(const [method,key] of [['GetAllParagraphs','paragraphs'],['GetAllTables','tables'],['CheckAllRunContent','runs']]) {
    const original=f.doc[method];f.doc[method]=function(...args){calls[key]++;return original.apply(this,args);};
  }
  f.usage();assert.deepEqual(calls,{paragraphs:1,tables:1,runs:1});
  const times=[];
  for(let i=0;i<5;i++)f.usage();
  for(let i=0;i<31;i++){const start=performance.now();f.usage();times.push(performance.now()-start);}
  times.sort((a,b)=>a-b);
  const result={harness:'native model/traversals, layout and JSON adapters; not an editor latency measurement',paragraphs:count,tables,headers:1,footers:1,footnotes:1,endnotes:1,samples:times.length,medianMs:times[15]};
  t.diagnostic(JSON.stringify(result));
  const directory=await mkdtemp(join(tmpdir(),'style-panel-benchmark-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  await writeFile(join(directory,'medicao-modelo.json'),JSON.stringify(result,null,2)+'\n');
});

test('a run without explicit rStyle never counts an inherited or linked character style', () => {
  const f=fixture();
  const run=f.run();run.Get_CompiledPr=()=>({RStyle:f.styleId('Heading 1 Char')});
  f.doc.Content.push(f.paragraph('Heading 1',[run]));
  assert.ok(!f.usage().used.includes(f.styleId('Heading 1 Char')));
});

// Run the actual component and effects; only the DOM/plugin boundary is replaced.
async function panelHarness({saved, blocked=false, catalog=styles, used=usage}={}) {
  const hooks=[], effects=[], callbacks=new Map(), lifecycle=new Map(), writes=[], storage=new Map(), methods=[], dialogs=[];
  const history={Index:0,Points:[{Items:[{}]}]};
  let cursor=0, tree, scans=0, reads=0, organizationWrites=0, visibility, rawOrganization=null;
  if(saved!==undefined)storage.set('onlyoffice.style-panel.filter.v1',saved);
  const h=(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity).filter(c=>c!==false&&c!=null)});
  const useRef=value=>{const i=cursor++;return hooks[i]||= {current:value};};
  const useState=initial=>{const i=cursor++;if(!hooks[i])hooks[i]={value:typeof initial==='function'?initial():initial};return [hooks[i].value,value=>{hooks[i].value=typeof value==='function'?value(hooks[i].value):value;}];};
  const useEffect=(fn,deps)=>{const i=cursor++;if(!hooks[i]||deps?.some((value,j)=>value!==hooks[i].deps[j])){effects.push(()=>{hooks[i]?.cleanup?.();hooks[i]={deps,cleanup:fn()};});}};
  const editor={asc_registerCallback:(event,fn)=>callbacks.set(event,fn),asc_unregisterCallback:(event,fn)=>{if(callbacks.get(event)===fn)callbacks.delete(event);}};
  const host={Asc:{editor},AscBuilder:{Word:{Api:{GetDocument:()=>({Document:{History:history}})}}}}, plugin={theme:{type:'dark'},info:{options:{}},executeCommand(){},executeMethod(method,...args){methods.push([method,...args]);},callCommand(command,a,b,done){done({applied:true});}};
  const marker=()=>{};
  const context={h,useState,useRef,useEffect,useMemo:fn=>fn(),panelStyles:model.panelStyles,displayStyles,defaultOrganization,styleKey,reconcileOrganization,createGroup,moveStyle,
    createOrganizationStore,organizationLimit,parseOrganization,organizationForStyleEdit:value=>value,runStyleCommand:(api,command,scope)=>{organizationWrites++;rawOrganization=scope.panelOrganization;return {saved:true};},canEditStyles:()=>true,
    styleMenuActions:()=>[{id:'native',label:'Ação nativa',run(){history.Points.push({Items:[{}]});history.Index++;}}],
    createPanelPointerDrag:()=>({cancel(){},destroy(){}}),
    CheckmarkRegular:marker,ChevronDownRegular:'chevron-down',ChevronRightRegular:marker,FolderAddRegular:marker,MoreHorizontalRegular:marker,SearchRegular:marker,TableRegular:marker,TextCaseTitleRegular:marker,TextNumberListLtrRegular:marker,TextParagraphRegular:marker,IconButton:marker,AppSelect:marker,
    Menu:{Root:marker,Trigger:marker,Portal:marker,Positioner:marker,Popup:marker,Item:marker},Tooltip:{Provider:marker,Root:marker,Trigger:marker,Portal:marker,Positioner:marker,Popup:marker},
    createRoot:()=>({render(){},unmount(){}}),Asc:{scope:{},plugin,PluginWindow:class{attachEvent(){}show(options){dialogs.push(options);}close(){}}},URL,location:{href:'http://local/panel'},parent:host,frameElement:{id:'test-panel'},
    localStorage:{getItem:key=>{if(blocked)throw Error('blocked');return storage.get(key)??null;},setItem:(key,value)=>{if(blocked)throw Error('blocked');writes.push([key,value]);storage.set(key,value);}},
    readPanelStyles:marker,readPanelStyleUsage:()=>{},readPanelOrganization:()=>{},readPanelDefaults:()=>{},applyPanelStyle:()=>{},
    readStyleData:(host,command)=>{if(command===context.readPanelStyles){reads++;return {styles:catalog.map(s=>({...s,text:{},paragraph:{}})),defaults:{text:{},paragraph:{}},current:'Heading 1'};}if(command===context.readPanelStyleUsage){scans++;return used;}if(command===context.readPanelOrganization)return {organization:rawOrganization};if(command===context.readPanelDefaults)return {defaults:{text:{},paragraph:{}}};return {validated:true};},
    document:{getElementById:()=>({}),documentElement:{dataset:{}}},IntersectionObserver:class{constructor(fn){visibility=fn;}observe(){}disconnect(){}},
    addEventListener:(event,fn)=>lifecycle.set(event,fn),removeEventListener:event=>lifecycle.delete(event),setTimeout,clearTimeout};
  context.styleDialogUrl='dialog-test.html';context.window=context;context.top={location:{href:'http://local/'}};host.focus=()=>{};
  vm.createContext(context);vm.runInContext(panelScript,context);
  function render(){cursor=0;tree=vm.runInContext('StylePanel()',context);while(effects.length)effects.shift()();return tree;}
  const tick=async()=>{await new Promise(resolve=>setImmediate(resolve));render();};
  const nodes=(node=tree)=>typeof node==='object'?[node,...node.children.flatMap(child=>nodes(child))]:[];
  const text=node=>typeof node==='object'?node.children.map(text).join(''):String(node);
  const find=predicate=>nodes().find(predicate);
  render();await tick();
  return {render,tick,nodes,text,find,callbacks,history,writes,storage,lifecycle,methods,dialogs,
    get tree(){return tree;},get scans(){return scans;},get reads(){return reads;},get organizationWrites(){return organizationWrites;},
    select:async value=>{find(n=>n.props.label==='Exibir estilos')?.props.onValueChange(value);await tick();},
    query:async value=>{find(n=>n.props['aria-label']==='Buscar estilos').props.onChange({target:{value}});await tick();},
    notify:async(event,value)=>{callbacks.get(event)?.(value);await tick();},visibility:async value=>{visibility([{isIntersecting:value}]);await tick();},
    enter:async()=>{find(n=>n.props.className==='sp-panel').props.onPointerEnter?.();await tick();},
    focus:async()=>{find(n=>n.props.className==='sp-panel').props.onFocus?.();await tick();},
    close(){for(const hook of hooks)hook?.cleanup?.();assert.equal(callbacks.size,0);assert.equal(lifecycle.size,0);}};
}

test('filter footer follows the list, restores only a valid global preference and never writes organization',async()=>{
  for(const saved of [undefined,'invalid','used','document','all']) {
    const p=await panelHarness({saved});
    try {
      const select=p.find(n=>n.props.label==='Exibir estilos');assert.ok(select,'filter selector exists');
      assert.equal(select.props.value,['used','document','all'].includes(saved)?saved:'used');
      assert.equal(p.scans,['document','all'].includes(saved)?0:1);
      const section=p.find(n=>n.props.className==='sp-panel');
      assert.equal(section.children[0].props.className,'sp-search');
      assert.ok(!section.children.some(n=>n.props?.className==='sp-view'),'view controls leave the header');
      assert.ok(p.nodes(section.children.at(-1)).some(n=>n.props.className==='sp-view'),'view controls belong to the footer');
      const footer=section.children.at(-1);
      assert.equal(footer.type,'footer');assert.equal(footer.props.className,'sp-filter');
      assert.equal(section.children.at(-2).props.className,'sp-list');
      assert.ok(p.nodes(footer).includes(select));
      const label=p.nodes(footer).find(n=>n.props.className==='sp-filter-label');
      assert.equal(p.text(label),'Exibir');
      assert.deepEqual(Array.from(select.props.options,n=>[n.value,n.label]),[['used','Estilos em uso'],['document','Estilos do documento'],['all','Todos os estilos']]);
      const before=p.organizationWrites,reads=p.reads;
      await p.select('document');await p.select('all');await p.select('used');
      assert.equal(p.reads,reads);assert.equal(p.organizationWrites,before);
      assert.ok(p.writes.every(([key])=>key==='onlyoffice.style-panel.filter.v1'));
      assert.equal(p.storage.get('onlyoffice.style-panel.filter.v1'),'used');
    } finally {p.close();}
  }
  const p=await panelHarness({blocked:true});try{await p.select('all');assert.equal(p.find(n=>n.props.label==='Exibir estilos').props.value,'all');}finally{p.close();}
});

test('Novo estilo sits after search, opens the create dialog and is disabled while busy',async()=>{
  const p=await panelHarness();
  try {
    const row=p.find(n=>n.props.className==='sp-search');
    const button=row.children.find(n=>n.type==='button'&&p.text(n)==='Novo estilo');
    assert.ok(button,'create button is inside the search row');assert.equal(button.props.type,'button');
    assert.ok(row.children.indexOf(button)>row.children.findIndex(n=>n.type==='input'));
    assert.equal(button.props.disabled,false);
    const apply=p.find(n=>n.props.render?.props['aria-label']==='Aplicar Heading 1');
    const pending=apply.props.onClick();p.render();
    assert.equal(p.find(n=>n.type==='button'&&p.text(n)==='Novo estilo').props.disabled,true);
    await pending;await p.tick();
    assert.equal(p.find(n=>n.type==='button'&&p.text(n)==='Novo estilo').props.disabled,false);
    button.props.onClick();
    assert.equal(p.dialogs.length,1);
    const url=new URL(p.dialogs[0].url);
    assert.equal(url.searchParams.get('newStyle'),'1');assert.equal(url.searchParams.has('styleName'),false);
    assert.ok(!p.methods.some(([method])=>method==='AddWindowHeaderItem'));
    assert.doesNotMatch(panelSource,/installPanelHeader|panel-header/);
  } finally {p.close();}
});

test('footer selectors reuse the DS listbox upward, without native selects, and stay outside scrolling',async()=>{
  const p=await panelHarness();
  try {
    p.find(n=>n.type==='button'&&p.text(n)==='Lista').props.onClick();await p.tick();
    assert.ok(!p.find(n=>n.type==='select'));
    for(const label of ['Exibir estilos','Ordenar estilos']) {
      const select=p.find(n=>n.props.label===label);
      assert.ok(select);assert.equal(select.props.side,'top');
      assert.equal(select.props.popupClassName,'sp-select-popup');
    }
    const footer=p.find(n=>n.type==='footer');
    assert.equal(footer.children.at(-1).props.label,'Exibir estilos');
    const css=await readFile(new URL('extensions/style-editor/ui/src/panel.css',root),'utf8');
    assert.match(css,/\.sp-filter \{[^}]*flex: none/);
    assert.match(css,/\.sp-filter \{[^}]*border-top: 1px solid var\(--ui-border\)/);
    assert.match(css,/\.sp-list \{[^}]*flex: 1; min-height: 0; overflow: auto/);
    assert.match(css,/\.sp-segment button \{[^}]*width: 72px/);
  } finally {p.close();}
});

test('empty/search feedback waits for the catalog in every filter and for the first usage read in used',async()=>{
  for(const saved of [undefined,'used','document','all']) {
    const p=await panelHarness({saved,catalog:[]});
    try {
      for(const query of ['','inexistente']) {
        await p.query(query);
        assert.ok(!p.find(n=>n.props.className==='sp-filter-empty'),`${saved??'default'} waits for the catalog`);
      }
    } finally {p.close();}
  }
  const used={},p=await panelHarness({used});
  try {
    for(const query of ['','inexistente']) {
      await p.query(query);
      assert.ok(!p.find(n=>n.props.className==='sp-filter-empty'),'used waits for the first usage read');
    }
    used.used=[];await p.notify('asc_onUndoRedo');
    assert.ok(p.find(n=>n.props.className==='sp-filter-empty'),'loaded empty usage shows search feedback');
    await p.query('');assert.ok(p.text(p.tree).includes('Nenhum estilo em uso.'));
  } finally {p.close();}
});

test('empty/search recovery changes only the filter and keeps the query and current mark restricted',async()=>{
  const p=await panelHarness({used:{used:[],unknownTypes:[]},catalog:styles.map(s=>({...s,custom:false}))});
  try {
    assert.ok(p.text(p.tree).includes('Nenhum estilo em uso.'));
    p.find(n=>n.type==='button'&&p.text(n)==='Mostrar todos os estilos').props.onClick();await p.tick();
    assert.equal(p.find(n=>n.props.label==='Exibir estilos').props.value,'all');
    assert.equal(p.nodes().filter(n=>n.props.className==='sp-card is-current').length,1);
    await p.select('document');assert.ok(p.text(p.tree).includes('Nenhum estilo personalizado neste documento.'));
    assert.equal(p.nodes().filter(n=>n.props.className==='sp-card is-current').length,0);
    for(const mode of ['used','document']) {
      await p.select(mode);await p.query('Heading 2');
      assert.ok(p.text(p.tree).includes(`Nenhum estilo encontrado em ${mode==='used'?'Estilos em uso':'Estilos do documento'}.`));
      p.find(n=>n.type==='button'&&p.text(n)==='Buscar em todos os estilos').props.onClick();await p.tick();
      assert.equal(p.find(n=>n.props['aria-label']==='Buscar estilos').props.value,'Heading 2');
      assert.ok(p.find(n=>n.props.render?.props['aria-label']==='Aplicar Heading 2'));
    }
    await p.query('inexistente');assert.ok(p.text(p.tree).includes('Nenhum estilo encontrado.'));
  } finally {p.close();}
});

test('usage refresh is revision gated, active only in used, and covers native lifecycle and successful actions',async()=>{
  const p=await panelHarness();
  try {
    assert.equal(p.scans,1);
    await p.notify('asc_onParaStyleName','Heading 1');
    for(let i=0;i<20;i++){p.history.Points[0].Items.push({});await p.notify('asc_onParaStyleName','Heading 1');}
    assert.equal(p.scans,1,'typing/interface notifications do not scan');
    await p.notify('asc_onParaStyleName','Heading 2');assert.equal(p.scans,2,'changed name after native history change scans');
    await p.notify('asc_onParaStyleName','Heading 1');assert.equal(p.scans,2,'cursor movement without edits does not scan');
    p.history.Points[0].Items.push({});await p.enter();await p.focus();assert.equal(p.scans,3,'panel entry refreshes stale usage once');
    await p.select('document');const before=p.scans;
    await p.notify('asc_onInitEditorStyles');await p.notify('asc_onUndoRedo');await p.select('all');assert.equal(p.scans,before);
    await p.select('used');assert.equal(p.scans,before+1);await p.select('all');await p.select('used');assert.equal(p.scans,before+1);
    await p.notify('asc_onUndoRedo');assert.equal(p.scans,before+2);
    await p.notify('asc_onInitEditorStyles');assert.equal(p.scans,before+3);
    await p.visibility(false);await p.visibility(true);assert.equal(p.scans,before+4);
    p.lifecycle.get('pageshow')({persisted:true});await p.tick();assert.equal(p.scans,before+5);
    const apply=p.find(n=>n.props.render?.props['aria-label']==='Aplicar Heading 1');await apply.props.onClick();await p.tick();assert.equal(p.scans,before+6);
    p.find(n=>n.props.onOpenChange)?.props.onOpenChange(true);await p.tick();
    await p.find(n=>n.props.onClick&&p.text(n)==='Ação nativa').props.onClick();await p.tick();assert.equal(p.scans,before+7);
    assert.equal(p.organizationWrites,0);
  } finally {p.close();}
});

test('our creation action marks native paragraph/character/table styles custom and ToJSON retains the flag',async()=>{
  const source=await readFile(new URL('extensions/style-editor/plugin/commands.js',root),'utf8');
  const json=await readFile(new URL('validation/sources/sdkjs/word/fromToJSON.js',root),'utf8');
  const f=engine();
  f.cx.AscJsonConverter={WriterToJSON:function(){}};
  f.cx.AscJsonConverter.WriterToJSON.prototype.SerWordStyle=vm.runInContext('('+nativeMethod(json,'WriterToJSON.prototype.SerWordStyle =')+')',f.cx);
  // Formatting codecs are outside this contract; customStyle uses the real serializer.
  for(const key of ['SerParaPr','SerTextPr','SerTablePr','SerTableCellPr','SerTableRowPr','SerTableStylePr'])f.cx.AscJsonConverter.WriterToJSON.prototype[key]=()=>({});
  const toJSON=f.method('builder','ApiStyle.prototype.ToJSON =');
  f.cx.private_GetStyles=()=>f.styles;
  const reader={RestoredStylesMap:{},
    TextPrFromJSON:()=>new f.cx.CTextPr(),ParaPrFromJSON:()=>new f.cx.CParaPr(),TablePrFromJSON:()=>new f.cx.CTablePr(),
    TableRowPrFromJSON:()=>new f.cx.CTableRowPr(),TableCellPrFromJSON:()=>new f.cx.CTableCellPr(),TableStylePrFromJSON:()=>new f.cx.CTableStylePr()};
  const restore=vm.runInContext('('+nativeMethod(json,'ReaderFromJSON.prototype.StyleFromJSON =')+')',f.cx);
  const create=f.document.CreateStyle;
  f.document.CreateStyle=function(...args){const style=create.apply(this,args);style.ToJSON=toJSON;style.GetNoIndentAfter=()=>undefined;style.GetNoSpacingAfter=()=>undefined;return style;};
  Object.assign(f.cx.api,{CreateTextPr:()=>({TextPr:{}}),CreateParaPr:()=>({ParaPr:{}})});
  vm.runInContext(source,f.cx);
  f.history.Index=0;f.history.Points=[{Items:[]}];
  for(const type of ['paragraph','character','table']) {
    const name='Criado no editor '+type;
    f.cx.Asc.scope={styleCreate:{name,type,changes:{}}};f.cx.Api=f.cx.api;
    const result=vm.runInContext('createStyle()',f.cx);
    assert.equal(result.created,true,result.error);
    const native=f.native(name),wrapped=f.document.GetAllStyles().find(s=>s.GetName()===name);
    assert.equal(JSON.parse(toJSON.call({...wrapped,GetNoIndentAfter:()=>undefined,GetNoSpacingAfter:()=>undefined})).customStyle,true,type);
    assert.equal(f.catalog().styles.find(s=>s.name===name).custom,true,type);
    const serialized=JSON.parse(toJSON.call({...wrapped,GetNoIndentAfter:()=>undefined,GetNoSpacingAfter:()=>undefined}));
    serialized.name+=' restaurado';
    const restored=restore.call(reader,serialized);
    assert.equal(restored.IsCustom(),true,type+' native JSON round-trip');
    assert.equal(f.catalog().styles.find(s=>s.name===serialized.name).custom,true);
    const flag=f.history.Points[0].Items.find(change=>change instanceof f.cx.CChangesStyleCustom&&change.Class===native&&change.New===true);
    assert.ok(flag,'custom flag is part of the existing action history');
  }
  assert.equal(f.history.Points.length,1,'no extra undo action');
});

test('usage entry fallback detects replaced history points/items even at identical index and counts',async()=>{
  const p=await panelHarness({saved:'document'});
  try {
    assert.equal(p.scans,0);await p.select('all');assert.equal(p.scans,0);await p.select('used');assert.equal(p.scans,1);
    p.history.Points[0]={Items:[{}]};await p.focus();assert.equal(p.scans,2);
    p.history.Points[0].Items[0]={};await p.enter();assert.equal(p.scans,3);
    await p.focus();await p.enter();assert.equal(p.scans,3);
  } finally {p.close();}
});

// Relative anchors may be absent from both the filter and the search result.
test('v2 relative moves resolve against the full catalog before usage/custom filters and search', () => {
  const catalog = ['Anchor A', 'Anchor B', 'Visible C', 'Visible D'].map((name, index) => ({
    id: String(index), name, type: 'paragraph', custom: index >= 2,
  }));
  const [a, b, , d] = catalog.map(styleKey);
  for (const view of ['list', 'groups']) {
    const state = parseOrganization(JSON.stringify({ ...defaultOrganization(), version: 2, view, sort: 'original',
      moves: { [view === 'list' ? '_original' : 'other']: [[d, b, a]] },
    }));
    const before = JSON.stringify(state);
    for (const mode of ['used', 'document']) for (const query of ['', 'Visible']) {
      const filter = { mode, usage: { used: ['2', '3'] } };
      assert.deepEqual(names(shown(displayStyles(catalog, state, query, filter))), ['Visible D', 'Visible C']);
      // Removing the successor must still allow the hidden predecessor to anchor the move.
      assert.deepEqual(names(shown(displayStyles(catalog.filter(style => style.id !== '1'), state, query, filter))), ['Visible D', 'Visible C']);
    }
    assert.equal(JSON.stringify(state), before);
  }
});
