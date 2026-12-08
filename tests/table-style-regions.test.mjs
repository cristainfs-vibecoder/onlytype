import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/word/Editor/Styles/para-spacing.js',
  'validation/sources/sdkjs/common/FontFeatures.js',
  'validation/sources/sdkjs/word/apiBuilder.js',
  'validation/sources/sdkjs/word/Editor/Table.js',
  'validation/sources/sdkjs/common/commonDefines.js',
  'validation/sources/sdkjs/word/Editor/Table/TableChanges.js',
  'validation/sources/sdkjs/common/HistoryCommon.js',
  'validation/sources/sdkjs/word/Editor/Serialize2.js',
  'validation/sources/sdkjs/common/SerializeCommonWordExcel.js',
  'validation/sources/sdkjs/word/Editor/Document.js',
  'validation/sources/sdkjs/word/Editor/DocumentContent.js',
  'validation/sources/sdkjs/word/Editor/LogicDocumentController.js',
  'validation/sources/sdkjs/word/Editor/DocumentContentElementBase.js',
  'validation/sources/sdkjs/word/Editor/Table/TableRecalculate.js',
  'validation/sources/sdkjs/word/api.js',
  'validation/sources/sdkjs/word/Editor/Comparison.js');
describe('table-style-regions', { skip }, async () => {
// Load sources before registering tests: --test-force-exit can exit at a later top-level await.
const commands=await readFile(new URL('../extensions/style-editor/plugin/commands.js',import.meta.url),'utf8');
const source=await readFile(new URL('../validation/sources/sdkjs/word/Editor/Styles.js',import.meta.url),'utf8');
const spacing=await readFile(new URL('../validation/sources/sdkjs/word/Editor/Styles/para-spacing.js',import.meta.url),'utf8');
const features=await readFile(new URL('../validation/sources/sdkjs/common/FontFeatures.js',import.meta.url),'utf8');
const builderSource=await readFile(new URL('../validation/sources/sdkjs/word/apiBuilder.js',import.meta.url),'utf8');
const tableSource=await readFile(new URL('../validation/sources/sdkjs/word/Editor/Table.js',import.meta.url),'utf8');
const commonDefines=await readFile(new URL('../validation/sources/sdkjs/common/commonDefines.js',import.meta.url),'utf8');
const tableChangesSource = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Table/TableChanges.js', import.meta.url), 'utf8');
const historySource = await readFile(new URL('../validation/sources/sdkjs/common/HistoryCommon.js', import.meta.url), 'utf8');
const serializeSource = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Serialize2.js', import.meta.url), 'utf8');
const serializationCommon = await readFile(new URL('../validation/sources/sdkjs/common/SerializeCommonWordExcel.js', import.meta.url), 'utf8');
const documentSource = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Document.js', import.meta.url), 'utf8');
const contentSource = await readFile(new URL('../validation/sources/sdkjs/word/Editor/DocumentContent.js', import.meta.url), 'utf8');
const controllerSource = await readFile(new URL('../validation/sources/sdkjs/word/Editor/LogicDocumentController.js', import.meta.url), 'utf8');
const elementSource = await readFile(new URL('../validation/sources/sdkjs/word/Editor/DocumentContentElementBase.js', import.meta.url), 'utf8');
const recalcSource = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Table/TableRecalculate.js', import.meta.url), 'utf8');
const apiSource = await readFile(new URL('../validation/sources/sdkjs/word/api.js', import.meta.url), 'utf8');
const nativeLineRules=Object.fromEntries([...commonDefines.matchAll(/var (linerule_(?:AtLeast|Auto|Exact))\s*=\s*(0x[0-9a-f]+)/gi)].map(([,name,value])=>[name,Number(value)]));
const builderFunction=marker=>{
 const start=builderSource.indexOf(marker),body=builderSource.indexOf('function',start);
 return builderSource.slice(body,builderSource.indexOf('\n\t}',body)+3);
};
function fixture(){
 const namespace=()=>new Proxy(function(){},{get(t,k){return k in t?t[k]:namespace();}});
 const c={Asc:{LigaturesType:{None:0},c_oAscShd:{Nil:1,Clear:0}},AscCommon:namespace(),AscFormat:namespace(),AscFonts:{},AscWord:{},g_dKoef_pt_to_mm:25.4/72,border_Single:1};c.window=c;vm.createContext(c);
 vm.runInContext(features,c);
 vm.runInContext(source.slice(source.indexOf('function CDocumentColor('),source.indexOf('function CTextMetrics(')),c);
 vm.runInContext(spacing,c);
 vm.runInContext(source.slice(source.indexOf('function CParaTab('),source.indexOf('CParaPr.prototype.InitDefault =')),c);
 vm.runInContext(source.slice(source.indexOf('function CTableStylePr()'),source.indexOf('function CStyle(')),c);
 Object.assign(c.Asc,nativeLineRules);
 Object.assign(c,{tblwidth_Auto:0,tblwidth_Mm:1,tblwidth_Nil:2,tblwidth_Pct:3});
 vm.runInContext(builderFunction('function private_Twips2MM(')+'\n'+builderFunction('function private_GetTableMeasure('),c);
 const marginSetters=Object.fromEntries(['Left','Right'].map(side=>['SetCellMargin'+side,vm.runInContext('('+builderFunction('ApiTableCellPr.prototype.SetCellMargin'+side+' =')+')',c)]));
 Object.assign(c,{styletype_Paragraph:1,styletype_Character:2,styletype_Table:3,styletype_Numbering:4,private_GetWordLogicDocument:()=>null});
 Object.assign(c.AscWord,{styletype_Paragraph:1,styletype_Character:2,styletype_Table:3,styletype_Numbering:4});
 const fields=['TableWholeTable','TableFirstRow','TableLastRow','TableFirstCol','TableLastCol','TableBand1Horz','TableBand2Horz','TableBand1Vert','TableBand2Vert','TableTLCell','TableTRCell','TableBLCell','TableBRCell'];
 const native=new c.CTableStylePr();native.Get_Id=()=>'table-test'; for(const f of fields)native[f]=new c.CTableStylePr();
 native.Id='table-test';native.Type=3;native.BasedOn=null;native.Get_Type=()=>3;
 native.TextPr.FontFeatures='ss02=3';native.TextPr.Bold=true;native.TableFirstRow.TextPr.Bold=true;native.TableLastRow.TextPr.Italic=true;
 const writes=[];for(const f of [...fields,'TextPr','ParaPr','TablePr','TableCellPr','TableRowPr'])native['Set_'+f]=value=>{native[f]=value;writes.push(f);};
 const style={GetName:()=> 'Table',SetTextPr:value=>native.Set_TextPr(value.TextPr),SetParaPr:value=>native.Set_ParaPr(value.ParaPr),Style:native,GetType:()=> 'table',ToJSON:()=>JSON.stringify({styleId:'table-test',basedOn:native.BasedOn}),GetTextPr:()=>({TextPr:native.TextPr.Copy()}),GetParaPr:()=>({ParaPr:native.ParaPr.Copy()})};
 const stylesByName={Table:style};
 const method=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start))).trim().replace(/^[A-Za-z_]+\s*:\s*/,'').replace(/,\s*$/,'');
 const registry={Style:{'table-test':native},Default:new c.CTableStylePr(),Get(id){return this.Style[id];},Get_Pr:vm.runInContext('('+method('    Get_Pr : function(','    Get_Next : function(')+')',c),Internal_Get_Pr:vm.runInContext('('+method('    Internal_Get_Pr : function(','    Document_Get_AllFontNames : function')+')',c)};
 const logic={GetStyles:()=>registry,GetNumbering:()=>({Num:{},GetNum(){}}),Get_Theme:()=>({}),Get_ColorMap:()=>({})};
 const fill=(role,mods=[])=>({fill:{color:{color:{id:role},Mods:{Mods:mods}}},check(){},getRGBAColor:()=>({R:79,G:129,B:189}),createDuplicate(){return fill(this.fill.color.color.id,this.fill.color.Mods.Mods.map(v=>({...v})));}});
 const wrap=text=>({TextPr:text,SetColor(value){this.TextPr.Color=value.role===undefined?new c.CDocumentColor(...value.rgb,value.auto):undefined;this.TextPr.Unifill=value.role===undefined?undefined:fill(value.role,value.tint>0?[{name:'lumMod',val:Math.round((1-value.tint)*100000)},{name:'lumOff',val:Math.round(value.tint*100000)}]:value.tint<0?[{name:'lumMod',val:Math.round((1+value.tint)*100000)}]:[]);},SetShd(){this.TextPr.Shd=new c.CDocumentShd();this.TextPr.Shd.Value=0;}});
 let created;const tables=[];
 const api={GetDocument:()=>({Document:logic,GetStyle:name=>stylesByName[name],GetAllStyles:()=>Object.values(stylesByName),GetAllTables:()=>tables,CreateStyle:()=>{const target=new c.CTableStylePr();Object.assign(target,{Id:'copy',Type:3,BasedOn:null,Get_Id:()=> 'copy',Get_Type:()=>3});registry.Style.copy=target;for(const field of [...fields,'TablePr','TableCellPr','TableRowPr'])target['Set_'+field]=value=>{target[field]=value;};created={GetName:()=>'Copy',GetType:()=>'table',ToJSON:()=>'{"styleId":"copy"}',Style:target,SetBasedOn:base=>{target.BasedOn=base.Style.Get_Id();},SetTextPr:value=>{target.TextPr=value.TextPr;},SetParaPr:value=>{target.ParaPr=value.ParaPr;}};return created;}}),CreateTextPr:()=>wrap(new c.CTextPr()),CreateParaPr:()=>({ParaPr:new c.CParaPr(),SetBottomBorder(){this.ParaPr.Brd.Bottom=new c.CDocumentBorder();this.ParaPr.Brd.Bottom.Size=.176;}}),CreateTableRowPr:()=>({RowPr:new c.CTableRowPr(),private_OnChange(){},SetHeight:vm.runInContext('('+builderFunction('ApiTableRowPr.prototype.SetHeight =')+')',c)}),CreateTableCellPr:()=>({CellPr:new c.CTableCellPr(),private_OnChange(){},...marginSetters}),ThemeColor:(role,tint=0)=>({role:{accent1:0,accent2:1,accent3:2}[role],tint}),Color:(...args)=>({rgb:args[0]==='auto'?[0,0,0]:args,auto:args[0]==='auto'})};
 const run=(tableChanges,preview=false,changes={})=>vm.runInNewContext(commands+'\nwriteStyle(Api,Asc.scope)',{Api:api,Asc:{scope:{styleName:'Table',styleChanges:{...changes,tableChanges},stylePreview:preview}},AscWord:c.AscWord});
 const apply=tableChanges=>vm.runInNewContext(commands+'\nwriteStyle()', {Api:api,Asc:{scope:{styleName:'Table',styleChanges:{tableChanges}}},AscWord:c.AscWord});
 const copy=(options={},preview=false)=>vm.runInNewContext(commands+(preview?'\nwriteStyle(Api,Asc.scope)':'\nwriteStyle()'), {Api:api,Asc:{scope:{styleCreate:{name:'Copy',type:'table',sourceId:'table-test',sourceDefinition:style.ToJSON(),changes:{},...options},stylePreview:preview}},AscWord:c.AscWord});
 const read=()=>{
  native.Get_Type=()=>3;
  const document={Document:{GetStyles:()=>registry}};
  const reader={text:value=>({Bold:value.Bold}),shading:value=>value,border:value=>value};
  return vm.runInNewContext(commands+'\nnativeTableStyleData(document,style,reader)',{document,style,reader});
 };
 const addBase=()=>{
  const value=new c.CTableStylePr();for(const field of fields)value[field]=new c.CTableStylePr();
  Object.assign(value,{Id:'table-base',Type:3,BasedOn:null,Get_Id:()=> 'table-base',Get_Type:()=>3});registry.Style['table-base']=value;
  stylesByName.Base={...style,Style:value,GetName:()=> 'Base',ToJSON:()=>JSON.stringify({styleId:'table-base',basedOn:value.BasedOn}),GetTextPr:()=>({TextPr:value.TextPr.Copy()}),GetParaPr:()=>({ParaPr:value.ParaPr.Copy()})};return value;
 };
 return {native,writes,run,apply,copy,read,c,fill,addBase,registry,api,style,stylesByName,tables,measurement:(type,value)=>new c.CTableMeasurement(type,value),get created(){return created;}};
}
test('applying a table style invalidates native table caches without clearing direct formatting',()=>{
 const f=fixture(),c=f.c;
 c.ApiStyle=function(){};Object.setPrototypeOf(f.style,c.ApiStyle.prototype);
 c.CChangesTableTableStyle=function(owner,oldValue,newValue){Object.assign(this,{owner,oldValue,newValue});};
 c.AscCommon.History={Add(){}};
 const methods={};
 for(const name of ['Set_TableStyle','Get_TableStyle','Recalc_CompiledPr','Recalc_CompiledPr2']){
  const start=tableSource.indexOf('CTable.prototype.'+name+' = function');
  const body=tableSource.indexOf('function',start),end=tableSource.indexOf('\n};',body);
  methods[name]=vm.runInContext('('+tableSource.slice(body,end+2)+')',c);
 }
 const setStyle=vm.runInContext('('+builderFunction('ApiTable.prototype.SetStyle =')+')',c);
 const makeTable=id=>{
  const native=Object.assign({TableStyle:id,Content:[],CompiledPr:{NeedRecalc:false},RecalcInfo:{RecalcBorders(){}},Clear_DirectFormatting(){throw Error('Direct formatting must be preserved');}},methods);
  const wrapper={Table:native,SetStyle:setStyle};f.tables.push(wrapper);return native;
 };
 const child={...f.style,Style:{Get_Id:()=> 'child-style',Get_Type:()=>3,BasedOn:'table-test'}};
 Object.setPrototypeOf(child,c.ApiStyle.prototype);f.stylesByName.Child=child;
 const used=makeTable('table-test'),derived=makeTable('child-style'),unrelated=makeTable('other-style');
 const result=f.apply({firstRow:{bold:false}});
 assert.equal(result.saved,true,result.error);
 assert.equal(used.CompiledPr.NeedRecalc,true,'An open table must repaint after its conditional style changes');
 assert.equal(derived.CompiledPr.NeedRecalc,true,'Tables using a derived style must also repaint');
 assert.equal(unrelated.CompiledPr.NeedRecalc,false,'Unrelated tables must not be invalidated');
 used.CompiledPr.NeedRecalc=false;
 const preview=f.run({firstRow:{bold:true}},true);assert.equal(preview.prepared,true,preview.error);
 assert.equal(used.CompiledPr.NeedRecalc,false,'A preview must not touch the live table');
});
test('table regions keep an explicit false and preserve all other owners and imported leaves',()=>{
 const f=fixture();const result=f.apply({firstRow:{bold:false}});assert.equal(result.saved,true,result.error);
 assert.equal(f.native.TableFirstRow.TextPr.Bold,false);assert.equal(f.native.TextPr.Bold,true);assert.equal(f.native.TextPr.FontFeatures,'ss02=3');assert.equal(f.native.TableLastRow.TextPr.Italic,true);assert.deepEqual(f.writes,['TableFirstRow']);
});
test('restoring the global bold removes only its two native owners and preserves regional exceptions',()=>{
 const f=fixture();f.native.TableWholeTable.TextPr.Bold=true;assert.equal(f.apply({wholeTable:{bold:null}}).saved,true);
 assert.equal(f.native.TextPr.Bold,undefined);assert.equal(f.native.TableWholeTable.TextPr.Bold,undefined);assert.equal(f.native.TableFirstRow.TextPr.Bold,true);assert.equal(f.native.TextPr.FontFeatures,'ss02=3');
});
test('table preflight and invalid regions never write to the source style',()=>{
 const f=fixture();assert.equal(f.run({firstRow:{bold:false}}).validated,true);assert.deepEqual(f.writes,[]);
 for(const patch of [{unknown:{bold:true}},{firstRow:{bold:'false'}},{firstRow:{fontSize:-1}},{firstRow:{margins:-1}}])assert.ok(f.apply(patch).error);
 assert.deepEqual(f.writes,[]);assert.equal(f.native.TableFirstRow.TextPr.Bold,true);
});
test('a table style copy preserves all conditional regions and hidden row and cell properties',()=>{
 const f=fixture();f.native.TableRowPr.CantSplit=true;f.native.TableCellPr.NoWrap=true;f.native.TableBRCell.TextPr.FontSizeCS=17;
 const result=f.copy();assert.equal(result.saved,true,result.error);
 assert.equal(f.created.Style.TableFirstRow.TextPr.Bold,true);assert.equal(f.created.Style.TableLastRow.TextPr.Italic,true);assert.equal(f.created.Style.TableBRCell.TextPr.FontSizeCS,17);
 assert.equal(f.created.Style.TableRowPr.CantSplit,true);assert.equal(f.created.Style.TableCellPr.NoWrap,true);assert.equal(f.created.Style.TextPr.FontFeatures,'ss02=3');assert.deepEqual(f.writes,[]);
});
test('the table snapshot distinguishes an owned false and zero from the global defaults without mutation',()=>{
 const f=fixture();f.native.TableFirstRow.TextPr.Bold=false;f.native.TableFirstRow.TableCellPr.TableCellMar={Left:f.measurement(1,0),Right:f.measurement(1,0)};
 const result=f.read();assert.equal(Object.keys(result.regions).length,13);
 assert.equal(result.regions.firstRow.own.bold,false);assert.equal(result.regions.firstRow.values.bold,false);assert.equal(result.regions.firstRow.inherited.bold,true);
 assert.equal(result.regions.firstRow.own.margins.Left.value,0);assert.equal(result.regions.lastRow.own.bold,undefined);assert.equal(result.regions.lastRow.values.bold,true);assert.deepEqual(f.writes,[]);
});
test('regional shading keeps the native global pattern and foreground when only its base color changes',()=>{
 const f=fixture(),shading=new f.c.CDocumentShd();shading.Value=32;shading.Color=new f.c.CDocumentColor(10,20,30);shading.Fill=new f.c.CDocumentColor(240,230,220);f.native.TableCellPr.Shd=shading;
 const result=f.run({firstRow:{background:{base:{hex:'#abcdef'}}}},true);assert.equal(result.prepared,true,result.error);
 const value=result.table.regions.TableFirstRow.TableCellPr.Shd;assert.equal(value.Value,32);assert.equal(value.Color.r,10);assert.equal(value.Fill.r,171);assert.equal(shading.Fill.r,240);assert.deepEqual(f.writes,[]);
});
test('a regional draft uses the new global shading independently of the input area order',()=>{
 for(const patches of [{firstRow:{background:{foreground:{hex:'#654321'}}},wholeTable:{background:{base:{hex:'#123456'},density:50}}},{wholeTable:{background:{base:{hex:'#123456'},density:50}},firstRow:{background:{foreground:{hex:'#654321'}}}}]){
  const f=fixture();const result=f.run(patches,true);assert.equal(result.prepared,true,result.error);const value=result.table.regions.TableFirstRow.TableCellPr.Shd;
  assert.equal(value.Value,17);assert.equal(value.Fill.r,18);assert.equal(value.Color.r,101);assert.equal(f.native.TableWholeTable.TableCellPr.Shd,undefined);
 }
});
test('regional tint uses the new global theme and preserves unrelated modifiers',()=>{
 const f=fixture();f.native.TextPr.Unifill=f.fill(1,[{name:'satMod',val:80000}]);
 const result=f.run({firstRow:{textColor:{tint:.5}},wholeTable:{textColor:{theme:'accent3'}}},true);assert.equal(result.prepared,true,result.error);
 const value=result.table.regions.TableFirstRow.TextPr.Unifill;assert.equal(value.fill.color.color.id,2);assert.deepEqual(Array.from(value.fill.color.Mods.Mods,v=>({...v})),[{name:'satMod',val:80000},{name:'lumMod',val:50000},{name:'lumOff',val:50000}]);assert.equal(f.native.TextPr.Unifill.fill.color.color.id,1);
});
test('changing a regional border type preserves native inherited measures',()=>{
 const f=fixture();for(const side of ['Top','Bottom','Left','Right']){const value=new f.c.CDocumentBorder();value.Value=3;value.Size=2;value.Space=3;f.native.TableCellPr.TableCellBorders[side]=value;}
 const result=f.run({firstRow:{borders:'single'}},true);assert.equal(result.prepared,true,result.error);const value=result.table.regions.TableFirstRow.TableCellPr.TableCellBorders.Top;
 assert.equal(value.Value,1);assert.equal(value.Size,2);assert.equal(value.Space,3);assert.equal(f.native.TableCellPr.TableCellBorders.Top.Value,3);
});

test('every table area writes and restores only its exact native conditional owner',()=>{
 const mappings={wholeTable:'TableWholeTable',firstRow:'TableFirstRow',lastRow:'TableLastRow',firstColumn:'TableFirstCol',lastColumn:'TableLastCol',bandedRow:'TableBand1Horz',bandedRowEven:'TableBand2Horz',bandedColumn:'TableBand1Vert',bandedColumnEven:'TableBand2Vert',topLeftCell:'TableTLCell',topRightCell:'TableTRCell',bottomLeftCell:'TableBLCell',bottomRightCell:'TableBRCell'};
 for(const [region,field] of Object.entries(mappings)){
  const f=fixture();f.native[field].TextPr.Italic=true;
  assert.equal(f.apply({[region]:{bold:false}}).saved,true,region);assert.equal(f.native[field].TextPr.Bold,false,region);assert.deepEqual(f.writes,[field],region);
  assert.equal(f.apply({[region]:{bold:null}}).saved,true,region);assert.equal(f.native[field].TextPr.Bold,undefined,region);assert.equal(f.native[field].TextPr.Italic,true,region);assert.equal(f.native.TextPr.FontFeatures,'ss02=3');
 }
});
test('nonzero table cell margins use the installed builder conversion and retain vertical and other region margins',()=>{
 const f=fixture();f.native.TableFirstRow.TableCellPr.TableCellMar={Top:f.measurement(1,3),Bottom:f.measurement(1,5)};
 f.native.TableLastRow.TableCellPr.TableCellMar={Left:f.measurement(1,8)};
 const result=f.apply({firstRow:{margins:6}});assert.equal(result.saved,true,result.error);
 const margins=f.read().regions.firstRow.values.margins;
 for(const side of ['Left','Right']){assert.equal(margins[side].type,1);assert.ok(Math.abs(margins[side].value-6*25.4/72)<1e-10);assert.ok(Math.abs(margins[side].value*72/25.4-6)<1e-10);}
 assert.equal(f.native.TableFirstRow.TableCellPr.TableCellMar.Top.W,3);assert.equal(f.native.TableFirstRow.TableCellPr.TableCellMar.Bottom.W,5);assert.equal(f.native.TableLastRow.TableCellPr.TableCellMar.Left.W,8);
});
test('a real table base contributes conditional context while a changed base and reset are only prepared copies',()=>{
 const f=fixture(),base=f.addBase();base.TableCellPr.Shd=new f.c.CDocumentShd();base.TableCellPr.Shd.Value=32;base.TableCellPr.Shd.Fill=new f.c.CDocumentColor(240,230,220);base.TableFirstRow.TableCellPr.Shd=new f.c.CDocumentShd();base.TableFirstRow.TableCellPr.Shd.Value=17;base.TableFirstRow.TableCellPr.Shd.Fill=new f.c.CDocumentColor(80,90,100);
 f.native.BasedOn='table-base';f.native.TableFirstRow.TextPr.Bold=false;assert.equal(f.read().regions.firstRow.values.background.Value,17);
 const baseColor=[base.TableFirstRow.TableCellPr.Shd.Color.r,base.TableFirstRow.TableCellPr.Shd.Color.g,base.TableFirstRow.TableCellPr.Shd.Color.b];f.native.BasedOn=null;
 const result=f.run({firstRow:{background:{foreground:{hex:'#123456'}},bold:null}},true,{base:'Base'});assert.equal(result.prepared,true,result.error);
 assert.equal(result.table.regions.TableFirstRow.TableCellPr.Shd.Value,17);assert.equal(result.table.regions.TableFirstRow.TableCellPr.Shd.Fill.r,80);assert.equal(result.table.regions.TableFirstRow.TableCellPr.Shd.Color.r,18);assert.equal(result.table.regions.TableFirstRow.TextPr.Bold,undefined);
 assert.equal(f.native.TableFirstRow.TextPr.Bold,false);assert.deepEqual([base.TableFirstRow.TableCellPr.Shd.Color.r,base.TableFirstRow.TableCellPr.Shd.Color.g,base.TableFirstRow.TableCellPr.Shd.Color.b],baseColor);assert.equal(f.native.BasedOn,null);assert.deepEqual(f.writes,[]);
});

test('omitting the base when copying a table preserves native inheritance in partial preparation and the saved style',()=>{
 const f=fixture(),base=f.addBase();f.native.BasedOn='table-base';base.TableFirstRow.TableCellPr.Shd=new f.c.CDocumentShd();base.TableFirstRow.TableCellPr.Shd.Value=17;base.TableFirstRow.TableCellPr.Shd.Fill=new f.c.CDocumentColor(80,90,100);base.TableRowPr.CantSplit=true;f.native.TableCellPr.NoWrap=true;
 const preview=f.copy({changes:{tableChanges:{firstRow:{background:{foreground:{hex:'#123456'}}}}}},true);assert.equal(preview.prepared,true,preview.error);assert.equal(preview.basedOn,'table-base');
 assert.equal(preview.table.regions.TableFirstRow.TableCellPr.Shd.Value,17);assert.equal(preview.table.regions.TableFirstRow.TableCellPr.Shd.Fill.r,80);
 const result=f.copy();assert.equal(result.saved,true,result.error);assert.equal(f.created.Style.BasedOn,'table-base');
 const compiled=f.registry.Get_Pr('copy',3);assert.equal(compiled.TableFirstRow.TableCellPr.Shd.Fill.r,80);assert.equal(compiled.TableRowPr.CantSplit,true);assert.equal(f.created.Style.TableCellPr.NoWrap,true);
 assert.equal(f.native.BasedOn,'table-base');assert.deepEqual(f.writes,[]);
});
test('an explicit null base when copying a table removes inheritance without dropping own hidden properties',()=>{
 const f=fixture(),base=f.addBase();f.native.BasedOn='table-base';base.TableFirstRow.TextPr.FontSizeCS=17;f.native.TableCellPr.NoWrap=true;
 assert.equal(f.copy({base:null},true).basedOn,null);
 const result=f.copy({base:null});assert.equal(result.saved,true,result.error);assert.equal(f.created.Style.BasedOn,null);assert.equal(f.created.Style.TableCellPr.NoWrap,true);assert.equal(f.created.Style.TableFirstRow.TextPr.Bold,true);
 assert.equal(f.registry.Get_Pr('copy',3).TableFirstRow.TextPr.FontSizeCS,undefined);assert.equal(f.native.BasedOn,'table-base');
});

test('table structure, text, cells and rows write distinct native owners with point conversion',()=>{
 const f=fixture(),r=f.run({wholeTable:{tableAlignment:1,tableIndent:12,tableWidth:{type:'percent',value:100},tableLayout:'autofit',tableMarginTop:2,tableSpacing:4,rowBandSize:2,colBandSize:3},firstRow:{fontSize:10,italic:true,underline:false,paraAlignment:2,before:6,line:{rule:'exact',value:12},vAlign:1,noWrap:false,cellMargins:{Top:2,Bottom:3,Left:4,Right:5},rowHeight:{rule:'exact',value:18},cantSplit:true,tableHeader:true}},true);
 assert.equal(r.prepared,true,r.error);const whole=r.table.regions.TableWholeTable,head=r.table.regions.TableFirstRow,mm=25.4/72;
 assert.equal(whole.TablePr.TableW.Type,3);assert.equal(whole.TablePr.TableW.W,100);assert.equal(whole.TablePr.TableLayout,1);assert.equal(whole.TablePr.TableInd,12*mm);assert.equal(whole.TablePr.TableCellSpacing,4*mm);assert.equal(whole.TablePr.TableCellMar.Top.W,2*mm);
 assert.equal(head.TextPr.FontSize,10);assert.equal(head.ParaPr.Spacing.Before,6*mm);assert.equal(head.ParaPr.Spacing.LineRule,nativeLineRules.linerule_Exact);assert.equal(head.ParaPr.Spacing.Line,12*mm);assert.equal(head.TableRowPr.Height.HRule,nativeLineRules.linerule_Exact);assert.equal(head.TableRowPr.Height.Value,18*mm);assert.equal(head.TableCellPr.TableCellMar.Right.W,5*mm);assert.deepEqual(f.writes,[]);
});
test('owner guards reject dormant table and row declarations before mutation',()=>{
 for(const area of ['firstColumn','bandedColumn','topLeftCell','bottomRightCell']) for(const key of ['cantSplit','rowHeight','rowSpacing','tableHeader']){const f=fixture();assert.ok(f.run({[area]:{[key]:key==='rowHeight'?{rule:'exact',value:10}:true}},true).error,area+key);assert.deepEqual(f.writes,[]);}
 for(const area of ['firstRow','lastRow','firstColumn']){const f=fixture();assert.ok(f.run({[area]:{tableWidth:{type:'percent',value:100}}},true).error);}
 assert.ok(fixture().run({lastRow:{tableHeader:true}},true).error);
});
test('snapshot never folds table margins, table fill or table borders into the cell owner',()=>{
 const f=fixture();f.native.TablePr.TableCellMar={Top:f.measurement(1,9)};f.native.TablePr.Shd=new f.c.CDocumentShd();f.native.TablePr.Shd.Value=0;f.native.TablePr.TableBorders.InsideH=new f.c.CDocumentBorder();
 const r=f.read().regions.wholeTable;assert.equal(r.own.tableMarginTop,9);assert.equal(r.own.background,undefined);assert.equal(r.own.cellMargins,undefined);assert.ok(r.own.tableBackground);assert.ok(r.own['border.InsideH']);assert.equal(r.own['border.Top'],undefined);
});
test('own cell margins are a complete set; default and inherit are different declarations',()=>{
 const f=fixture();assert.ok(f.run({firstRow:{cellMargins:{Left:4}}},true).error);
 const r=f.run({firstRow:{cellMargins:{Top:1,Bottom:2,Left:3,Right:4}}},true);assert.equal(r.prepared,true,r.error);assert.equal(Object.keys(r.table.regions.TableFirstRow.TableCellPr.TableCellMar).length,4);
 assert.equal(f.run({firstRow:{cellMargins:'default'}},true).table.regions.TableFirstRow.TableCellPr.TableCellMar,null);
 assert.equal(f.run({firstRow:{cellMargins:null}},true).table.regions.TableFirstRow.TableCellPr.TableCellMar,undefined);
});
test('border edits and restoration touch only the selected real side and owner',()=>{
 const f=fixture();for(const side of ['Top','Bottom','InsideH','InsideV']){const b=new f.c.CDocumentBorder();b.Size=2;b.Value=1;f.native.TablePr.TableBorders[side]=b;}
 const r=f.run({wholeTable:{'border.Top':{type:'none'},'border.Bottom':null}},true);assert.equal(r.prepared,true,r.error);assert.equal(r.table.regions.TableWholeTable.TablePr.TableBorders.Top.Size,2);assert.equal(r.table.roots.TablePr.TableBorders.Bottom,undefined);assert.equal(r.table.roots.TablePr.TableBorders.InsideH.Size,2);assert.equal(r.table.roots.TablePr.TableBorders.InsideV.Size,2);
 assert.ok(f.run({firstRow:{'border.InsideH':{type:'single'}}},true).error);
});

test('DOCX lossy off declarations are refused over inherited values and otherwise omitted',()=>{
 const cases=[['background',{none:true},'TableCellPr','Shd'],['tableBackground',{none:true},'TablePr','Shd'],['tableHeader',false,'TableRowPr','TableHeader'],['rowHeight',{rule:'auto'},'TableRowPr','Height'],['tableSpacing','none','TablePr','TableCellSpacing'],['rowSpacing','none','TableRowPr','TableCellSpacing']];
 for(const [key,off,owner,field] of cases){
  const f=fixture(),base=f.addBase();f.native.BasedOn='table-base';
  if(field==='Shd'){base[owner][field]=new f.c.CDocumentShd();base[owner][field].Value=0;}
  else if(field==='Height')base[owner][field]=new f.c.CTableRowHeight(5,2);
  else base[owner][field]=field==='TableHeader'?true:3;
  const r=f.run({wholeTable:{[key]:off}},true);assert.match(r.error,/Não é preservado ao salvar em DOCX/,key);assert.deepEqual(f.writes,[]);
  const clean=fixture(),ok=clean.run({wholeTable:{[key]:off}},true);assert.equal(ok.prepared,true,ok.error);assert.equal(ok.table.regions.TableWholeTable[owner][field],undefined,key);
 }
});
test('whole-table reset removes root and whole declaration only for its displayed property',()=>{
 const f=fixture();f.native.Set_TableRowPr=v=>{f.native.TableRowPr=v;};f.native.Set_ParaPr=v=>{f.native.ParaPr=v;};
 f.native.TablePr.Shd=new f.c.CDocumentShd();f.native.TablePr.Shd.Value=0;f.native.TableCellPr.Shd=new f.c.CDocumentShd();f.native.TableCellPr.Shd.Value=0;
 const r=f.run({wholeTable:{background:null,before:null,rowHeight:null}},true);assert.equal(r.prepared,true,r.error);assert.equal(r.table.roots.TableCellPr.Shd,undefined);assert.equal(f.native.TablePr.Shd.Value,0);assert.equal(r.table.roots.TablePr,undefined);
});

test('expanded snapshots expose paragraph, row and cell declarations without inventing dormant owners',()=>{
 const f=fixture();const result=f.apply({wholeTable:{tableWidth:{type:'percent',value:100},tableLayout:'autofit',rowBandSize:2},firstRow:{fontSize:11,italic:false,before:0,line:{rule:'multiple',value:1.2},vAlign:2,noWrap:true,rowHeight:{rule:'exact',value:18},cantSplit:false,tableHeader:true,cellMargins:{Top:1,Bottom:2,Left:3,Right:4}}});assert.equal(result.saved,true,result.error);
 const r=f.read().regions;assert.equal(r.wholeTable.own.tableWidth.type,3);assert.equal(r.wholeTable.values.tableWidth.value,100);assert.equal(r.wholeTable.values.rowBandSize,2);
 assert.equal(r.firstRow.own.fontSize,11);assert.equal(r.firstRow.own.italic,false);assert.equal(r.firstRow.own.before,0);assert.equal(r.firstRow.values.line.value,1.2);assert.equal(r.firstRow.own.rowHeight.rule,nativeLineRules.linerule_Exact);assert.equal(r.firstRow.own.cantSplit,false);assert.equal(r.firstRow.own.tableHeader,true);assert.equal(r.firstRow.own.vAlign,2);assert.equal(r.firstRow.own.noWrap,true);
 assert.equal(r.firstColumn.values.rowHeight,undefined);assert.equal(r.firstRow.values.tableWidth,undefined);assert.equal(r.lastRow.own.tableHeader,undefined);
});

test('restoring whole-table paragraph and row fields commits their native roots and preserves unrelated root edits',()=>{
 const f=fixture();f.native.ParaPr.Spacing.Before=6;f.native.ParaPr.Ind.Left=8;f.native.TableRowPr.CantSplit=true;f.native.TableRowPr.TableCellSpacing=3;f.native.TableWholeTable.ParaPr.Spacing.Before=4;
 const r=f.apply({wholeTable:{before:null,cantSplit:null}});assert.equal(r.saved,true,r.error);
 assert.equal(f.native.ParaPr.Spacing.Before,undefined);assert.equal(f.native.TableWholeTable.ParaPr.Spacing.Before,undefined);assert.equal(f.native.ParaPr.Ind.Left,8);assert.equal(f.native.TableRowPr.CantSplit,undefined);assert.equal(f.native.TableRowPr.TableCellSpacing,3);assert.ok(f.writes.includes('ParaPr'));assert.ok(f.writes.includes('TableRowPr'));
});

test('row spacing follows the native table-default precedence without conflating its own declaration',()=>{
 const f=fixture();f.native.TablePr.TableCellSpacing=3;f.native.TableRowPr.TableCellSpacing=1;f.native.TableFirstRow.TableRowPr.TableCellSpacing=5;
 const regions=f.read().regions;assert.equal(regions.wholeTable.own.rowSpacing,1);assert.equal(regions.wholeTable.values.rowSpacing,3);assert.equal(regions.firstRow.values.rowSpacing,5);assert.equal(regions.lastRow.values.rowSpacing,3);
 assert.match(f.run({wholeTable:{rowSpacing:'none'}},true).error,/Não é preservado ao salvar em DOCX/);
 assert.match(f.run({firstRow:{rowSpacing:'none'}},true).error,/Não é preservado ao salvar em DOCX/);
});

test('line and height writes follow commonDefines and Auto line values remain multipliers',()=>{
 assert.deepEqual(nativeLineRules,{linerule_AtLeast:0,linerule_Auto:1,linerule_Exact:2});
 for(const [rule,constant] of [['atLeast','linerule_AtLeast'],['exact','linerule_Exact']]){
  const f=fixture(),r=f.run({firstRow:{line:{rule,value:12},rowHeight:{rule,value:18}}},true);assert.equal(r.prepared,true,r.error);
  const region=r.table.regions.TableFirstRow;assert.equal(region.ParaPr.Spacing.LineRule,nativeLineRules[constant],rule);assert.equal(region.TableRowPr.Height.HRule,nativeLineRules[constant],rule);
  assert.equal(region.ParaPr.Spacing.Line,12*25.4/72);assert.equal(region.TableRowPr.Height.Value,18*25.4/72);
 }
 for(const [rule,value,expected] of [['single',12,1],['multiple',1.25,1.25]]){
  const r=fixture().run({firstRow:{line:{rule,value}}},true);assert.equal(r.prepared,true,r.error);assert.equal(r.table.regions.TableFirstRow.ParaPr.Spacing.LineRule,nativeLineRules.linerule_Auto);assert.equal(r.table.regions.TableFirstRow.ParaPr.Spacing.Line,expected);
 }
});

function widthFixture() {
 const f=fixture(),c=f.c,history=[];
 c.AscDFH={};
 vm.runInContext(historySource,c);
 c.private_TableChangesCheckLock=()=>{};
 for(const name of ['CChangesTableTableW','CChangesTableTableLayout','CChangesTableTableStyle']) {
  const start=tableChangesSource.indexOf('function '+name+'('),merge=tableChangesSource.indexOf(name+'.prototype.Merge',start),next=tableChangesSource.indexOf('\n/**',start),end=merge<0?next:Math.min(merge,next);
  vm.runInContext(tableChangesSource.slice(start,end),c);
 }
 c.AscCommon.History={Add:change=>history.push(change)};
 c.Asc.editor={addMacroStepData(){}};c.tbllayout_AutoFit=1;c.styletype_Table=3;
 const methods={};
 for(const name of ['Set_TableW','SetTableLayout','private_InheritStyleWidth']) {
  const start=tableSource.indexOf('CTable.prototype.'+name+' = function'),body=tableSource.indexOf('function',start),end=tableSource.indexOf('\n};',body);
  methods[name]=vm.runInContext('('+tableSource.slice(body,end+2)+')',c);
 }
 const table=(id='table-test',layout=0)=>{
  const native=Object.assign({Pr:new c.CTablePr(),Content:[],Get_TableStyle:()=>id,Get_Styles:()=>f.registry,private_AddPrChange(){},Recalc_CompiledPr(){},Recalc_CompiledPr2(){},private_UpdateTableGrid(){}},methods);
  native.Pr.TableW=f.measurement(0,0);native.Pr.TableLayout=layout;
  native.Pr.TableInd=7;native.TableGrid=[23,57];
  const wrapper={Table:native,SetStyle(){native.refreshed=true;}};f.tables.push(wrapper);return native;
 };
 const child=(id,parent,{root,whole,layout}={})=>{
  const native=Object.assign(Object.create(f.native),{Id:id,Get_Id:()=>id,BasedOn:parent,TablePr:new c.CTablePr(),TableWholeTable:new c.CTableStylePr()});
  native.TablePr.TableW=root;native.TablePr.TableLayout=layout;native.TableWholeTable.TablePr.TableW=whole;
  f.registry.Style[id]=native;f.stylesByName[id]={...f.style,Style:native};return native;
 };
 return {...f,history,table,child};
}
const pageWidth={wholeTable:{tableWidth:{type:'percent',value:100},tableLayout:'autofit'}};
test('page width releases only matching tables without a closer child width and restores native history',()=>{
 const f=widthFixture();
 f.child('derived','table-test');f.child('grandchild','derived');
 f.child('own-root','table-test',{root:f.measurement(1,33)});
 f.child('own-whole','table-test',{whole:f.measurement(3,70)});
 f.child('under-own','own-whole');f.child('fixed-child','table-test',{layout:0});
 const affected=[f.table(),f.table('derived'),f.table('grandchild'),f.table('fixed-child')];
 const untouched=[f.table('own-root'),f.table('own-whole'),f.table('under-own'),f.table('unrelated')];
 const widths=affected.map(table=>table.Pr.TableW),otherWidths=untouched.map(table=>table.Pr.TableW);
 const result=f.apply(pageWidth);assert.equal(result.saved,true,result.error);
 for(const table of affected){assert.equal(table.Pr.TableW,undefined);assert.equal(table.Pr.TableInd,7);assert.deepEqual(table.TableGrid,[23,57]);}
 for(const table of affected.slice(0,3))assert.equal(table.Pr.TableLayout,undefined);
 assert.equal(affected[3].Pr.TableLayout,0,'A child declaring fixed layout is respected');
 untouched.forEach((table,index)=>assert.equal(table.Pr.TableW,otherWidths[index]));
 for(const change of [...f.history].reverse())change.Undo();
 affected.forEach((table,index)=>{assert.equal(table.Pr.TableW,widths[index]);assert.equal(table.Pr.TableLayout,0);});
 for(const change of f.history)change.Redo();
 for(const table of affected)assert.equal(table.Pr.TableW,undefined);
});
test('page width preflight and preview leave direct width untouched; other widths never normalize',()=>{
 const f=widthFixture(),table=f.table(),width=table.Pr.TableW;
 assert.equal(f.run(pageWidth).validated,true);assert.equal(f.run(pageWidth,true).prepared,true);assert.equal(table.Pr.TableW,width);assert.equal(f.history.length,0);
 const result=f.apply({wholeTable:{tableWidth:{type:'percent',value:75},tableLayout:'autofit'}});assert.equal(result.saved,true,result.error);assert.equal(table.Pr.TableW,width);assert.equal(f.history.length,0);
});
test('saving unrelated properties of a style with inherited page width preserves its own tables',()=>{
 const f=widthFixture(),base=f.addBase();base.TablePr.TableW=f.measurement(3,100);base.TablePr.TableLayout=1;f.native.BasedOn='table-base';
 const table=f.table(),width=table.Pr.TableW;const result=f.apply({firstRow:{bold:false}});assert.equal(result.saved,true,result.error);assert.equal(table.Pr.TableW,width);
});
test('native style application inherits declared widths and preserves same-ID builder refreshes',()=>{
 const f=widthFixture(),table=f.table();
 f.native.TablePr.TableW=f.measurement(3,100);f.native.TablePr.TableLayout=1;
 const start=tableSource.indexOf('CTable.prototype.Set_TableStyle = function'),body=tableSource.indexOf('function',start),end=tableSource.indexOf('\n};',body);
 const setStyle=vm.runInContext('('+tableSource.slice(body,end+2)+')',f.c);
 table.Clear_DirectFormatting=flag=>assert.equal(flag,false);
 table.TableStyle='table-test';table.Get_TableStyle=()=>table.TableStyle;
 const original=table.Pr.TableW;
 setStyle.call(table,'table-test',true);assert.equal(table.Pr.TableW,original);
 setStyle.call(table,'table-test');assert.equal(table.Pr.TableW,undefined);assert.equal(table.Pr.TableLayout,undefined);
 table.Pr.TableW=original;table.TableStyle='unrelated';
 f.history.length=0;
 setStyle.call(table,'table-test',true);assert.equal(table.Pr.TableW,original,'The no-clear path preserves width even for a different style');
 for(const change of [...f.history].reverse())change.Undo();
 assert.equal(table.TableStyle,'unrelated');assert.equal(table.Pr.TableW,original);
 for(const change of f.history)change.Redo();
 assert.equal(table.TableStyle,'table-test');assert.equal(table.Pr.TableW,original);
 table.Pr.TableW=original;f.native.TablePr.TableW=undefined;
 setStyle.call(table,'table-test');assert.equal(table.Pr.TableW,original,'Styles with no declared width retain native behavior');
});
test('native insertion follows the default table style without clearing grid or cell widths',()=>{
 const f=widthFixture(),table=f.table();f.native.TableWholeTable.TablePr.TableW=f.measurement(3,100);f.native.TableWholeTable.TablePr.TableLayout=1;
 const start=tableSource.indexOf('CTable.prototype.SetParagraphPrOnAdd = function'),body=tableSource.indexOf('function',start),end=tableSource.indexOf('\n};',body);
 const insert=vm.runInContext('('+tableSource.slice(body,end+2)+')',f.c);
 f.c.ParaTextPr=function(){};
 Object.assign(table,{SetApplyToAll(){},SetParagraphPr(){},AddToParagraph(){}});
 insert.call(table,{GetDirectParaPr:()=>({Copy:()=>({})}),Get_TextPr(){}});
 assert.equal(table.Pr.TableW,undefined);assert.equal(table.Pr.TableLayout,undefined);assert.deepEqual(table.TableGrid,[23,57]);
});

test('native table save/read keeps pct 5000 in the style and omits the normalized instance width',()=>{
 const f=widthFixture(),table=f.table();assert.equal(f.apply(pageWidth).saved,true);
 const c=f.c;
 for(const [text,name] of [[serializeSource,'c_oSerProp_tblPrType'],[serializeSource,'c_oSerWidthType'],[serializationCommon,'c_oSerPropLenType']]) {
  const start=text.indexOf('var '+name+' ='),end=text.indexOf('\n};',start);
  vm.runInContext(text.slice(start,end+3),c);
 }
 c.c_oSerConstants={ReadOk:0,ReadUnknown:1};c.ETblLayoutType={tbllayouttypeAutofit:0,tbllayouttypeFixed:1};c.tbllayout_Fixed=0;c.g_dKoef_twips_to_mm=25.4/1440;
 const method=name=>{
  const start=serializeSource.indexOf(name+': function('),body=serializeSource.indexOf('function',start),end=serializeSource.slice(body).match(/\n[\t ]*},/);
  return vm.runInContext('('+serializeSource.slice(body,body+end.index+end[0].length-1)+')',c);
 };
 const writeTblPr=method('WriteTblPr'),writeW=method('WriteW'),readW=method('ReadW'),parseW=method('ParseW');
 const save=properties=>{
  const items=[];let bytes=[];
  const writer={WriteW:writeW,WriteCellMar(){},memory:{WriteByte:value=>bytes.push(value),WriteLong:value=>{const b=Buffer.alloc(4);b.writeInt32LE(value);bytes.push(...b);}},bs:{WriteBorders(){},writeMmToTwips(){},WriteItem(type,callback){const previous=bytes;bytes=[];callback();items.push({type,bytes:Buffer.from(bytes)});bytes=previous;}}};
  writeTblPr.call(writer,properties);
  return items;
 };
 const styleItems=save(f.native.TableWholeTable.TablePr),instanceItems=save(table.Pr);
 const width=styleItems.find(item=>item.type===c.c_oSerProp_tblPrType.TableW);
 assert.ok(width);assert.equal(width.bytes.readInt32LE(5),5000);
 assert.ok(!instanceItems.some(item=>item.type===c.c_oSerProp_tblPrType.TableW));
 let offset=0;const reader={stream:{GetUChar:()=>width.bytes[offset++],GetULongLE:()=>{const value=width.bytes.readUInt32LE(offset);offset+=4;return value;}}};
 const reopened={Type:null,W:null,WDocx:null};
 while(offset<width.bytes.length){const type=width.bytes[offset++],length=width.bytes[offset++];assert.equal(readW.call(reader,type,length,reopened),0);}
 const measurement=f.measurement(0,0);parseW(reopened,measurement);
 assert.equal(measurement.Type,3);assert.equal(measurement.W,100);
 const instance=new c.CTablePr();assert.equal(instance.TableW,undefined);
});

function nativeFunction(text, marker, context, constructor=false) {
 const start=text.indexOf(marker);assert.notEqual(start,-1,marker);
 const body=text.indexOf('function',start),end=text.indexOf(constructor?'\n}':'\n};',body);
 return vm.runInContext('('+text.slice(body,end+2)+')',context);
}
function insertionFixture({width=false,unpatched=false,nested=false,atStart=true}={}) {
 const f=widthFixture(),c=f.c;
 if(width){f.native.TablePr.TableW=f.measurement(3,100);f.native.TablePr.TableLayout=1;}
 f.registry.Get_Default_TableGrid=()=> 'table-test';
 Object.assign(c,{CDocumentContentElementBase:nativeFunction(elementSource,'function CDocumentContentElementBase(',c,true),
  CTableAnchorPosition:function(){},CTablePage:function(){},ParaTextPr:function(){},
  CTableRecalcInfo:nativeFunction(recalcSource,'function CTableRecalcInfo(',c,true),
  c_oAscHAnchor:{Page:0},c_oAscVAnchor:{Page:0},c_oAscXAlign:{Center:0},c_oAscYAlign:{Center:0},
  table_Selection_Text:1,table_Selection_Common:0,docpostype_DrawingObjects:3});
 c.CTableRecalcInfo.prototype.RecalcBorders=nativeFunction(recalcSource,'CTableRecalcInfo.prototype.RecalcBorders =',c);
 c.AscCommon.g_oIdCounter={m_bLoad:true,Get_NewId:()=> 'inserted-table'};
 c.AscCommon.g_oTableId={Add(){}};
 c.AscCommon.CTableLook=function(){this.SetDefault=()=>{};};
 c.CTableRow=function(table,cols){this.cells=Array.from({length:cols},()=>({Row:this,Recalc_CompiledPr(){}}));this.Get_Cell=i=>this.cells[i];this.Get_CellsCount=()=>cols;this.Recalc_CompiledPr=()=>{};};
 c.CTable=nativeFunction(tableSource,'function CTable(',c,true);
 for(const name of ['Get_Styles','Get_TableStyle','Set_TableW','SetTableLayout','private_InheritStyleWidth','SetParagraphPrOnAdd','private_CopyTableGrid','private_AddPrChange','Recalc_CompiledPr','Recalc_CompiledPr2','private_UpdateTableGrid'])
  c.CTable.prototype[name]=nativeFunction(tableSource,'CTable.prototype.'+name+' =',c);
 if(unpatched)c.CTable.prototype.SetParagraphPrOnAdd=nativeFunction(tableSource.replace('\tthis.private_InheritStyleWidth();\n',''),'CTable.prototype.SetParagraphPrOnAdd =',c);
 // Only rendering, row linking and paragraph formatting are outside this insertion fixture.
 for(const name of ['private_LinkAllRows','Internal_ReIndexing','updateTrackRevisions','MoveCursorToStartPos','SetApplyToAll','SetParagraphPr','AddToParagraph'])c.CTable.prototype[name]=function(){};
 const paragraph={IsParagraph:()=>true,IsCursorAtBegin:()=>atStart,Get_SectionPr(){},GetDirectParaPr:()=>({Copy:()=>({})}),Get_TextPr(){},Split(){}};
 c.AscWord.Paragraph=function(){};
 const doc={Content:[paragraph],CurPos:{ContentPos:0,Type:0},CurPage:0,Pages:[{}],Selection:{Use:false},Styles:f.registry,
  Get_Styles:()=>f.registry,GetLogicDocument(){return this;},IsTrackRevisions:()=>false,
  GetCompatibilityMode:()=>15,Get_PageFields:()=>({X:20,XLimit:180}),SectionsInfo:{GetSectPrByElement:()=>({GetColumnCount:()=>1})},
  AddToContent(index,item){this.Content.splice(index,0,item);},Recalculate(){},UpdateSelection(){},UpdateInterface(){},UpdateRulers(){},
  Document_Is_SelectionLocked:()=>false,StartAction(){},FinalizeAction(){this.finalized=true;}};
 doc.DrawingDocument={m_oLogicDocument:doc};
 doc.controller_AddInlineTable=nativeFunction(documentSource,'CDocument.prototype.controller_AddInlineTable =',c);
 doc.AddInlineTable=nativeFunction(documentSource,'CDocument.prototype.AddInlineTable =',c);
 doc.Controller={LogicDocument:doc,AddInlineTable:nativeFunction(controllerSource,'CLogicDocumentController.prototype.AddInlineTable =',c)};
 if(nested){doc.LogicDocument=doc;doc.X=0;doc.XLimit=160;doc.IsTableCellContent=()=>false;doc.Controller.AddInlineTable=(...args)=>nativeFunction(contentSource,'CDocumentContent.prototype.AddInlineTable =',c).apply(doc,args);}
 f.registry.GetName=()=> 'Table';
 const start=apiSource.indexOf('asc_docs_api.prototype.put_Table '),body=apiSource.indexOf('function',start),end=apiSource.indexOf('\n\t};',body);
 const putTable=vm.runInContext('('+apiSource.slice(body,end+3)+')',c);
 return {...f,doc,putTable:()=>putTable.call({WordControl:{m_oLogicDocument:doc}},2,2)};
}
for(const width of [false,true])test('native AddInlineTable creates 2x2 with '+(width?'preferred':'no preferred')+' default width, patched and unpatched',()=>{
 for(const unpatched of [false,true])for(const nested of [false,true])for(const atStart of [false,true]){
  const f=insertionFixture({width,unpatched,nested,atStart}),table=f.doc.AddInlineTable(2,2);
  assert.ok(table);assert.equal(table.Parent,f.doc);assert.equal(table.LogicDocument,f.doc);
  assert.equal(table.Rows,2);assert.equal(table.Cols,2);assert.ok(f.doc.Content.includes(table));
  assert.deepEqual(Array.from(table.TableGrid),[80,80]);
  if(width&&!unpatched)assert.equal(table.Pr.TableW,undefined);else assert.equal(table.Pr.TableW.Type,0);
  for(const change of [...f.history].reverse())change.Undo();
  assert.equal(table.Pr.TableW.Type,0);
  for(const change of f.history)change.Redo();
  assert.doesNotThrow(()=>insertionFixture({width,unpatched,nested,atStart}).putTable());
 }
});
test('native put_Table null dereference predates width inheritance and bypasses table construction',()=>{
 for(const unpatched of [false,true]){
  const f=insertionFixture({width:true,unpatched});f.doc.CurPos.ContentPos=-1;
  assert.equal(f.doc.AddInlineTable(2,2),null);
  assert.throws(()=>f.putTable(),/Cannot read properties of null \(reading 'Get_TableStyle'\)/);
  assert.equal(f.history.length,0);
 }
});

test('regional effective borders use native table edge fallbacks without inventing declarations',()=>{
 const f=fixture(),base=f.addBase();f.native.BasedOn='table-base';
 for(const [index,side] of ['Top','Bottom','Left','Right','InsideH','InsideV'].entries()) {
  const b=new f.c.CDocumentBorder();b.Value=1;b.Size=(index+1)*.1;b.Color=new f.c.CDocumentColor(12,34,56);base.TablePr.TableBorders[side]=b;
 }
 const regions=f.read().regions;
 for(const [area,expected] of Object.entries({firstRow:['Top','InsideH','Left','Right'],lastRow:['InsideH','Bottom','Left','Right'],firstColumn:['Top','Bottom','Left','InsideV'],lastColumn:['Top','Bottom','InsideV','Right'],topLeftCell:['Top','InsideH','Left','InsideV'],bottomRightCell:['InsideH','Bottom','InsideV','Right']})) {
  ['Top','Bottom','Left','Right'].forEach((side,index)=>{
   assert.equal(regions[area].own['border.'+side],undefined);
   assert.equal(regions[area].values['border.'+side].Size,base.TablePr.TableBorders[expected[index]].Size,area+' '+side);
   assert.equal(regions[area].inherited['border.'+side].Size,base.TablePr.TableBorders[expected[index]].Size);
  });
 }
 f.native.TablePr.TableCellSpacing=2;
 assert.equal(f.read().regions.firstRow.values['border.Top'].Size,base.TablePr.TableBorders.InsideH.Size,'Spaced cells use inside rules at the table edge, like Get_Border');
 const own=new f.c.CDocumentBorder();own.Value=-1;own.Size=2;f.native.TableFirstRow.TableCellPr.TableCellBorders.Bottom=own;
 assert.equal(f.read().regions.firstRow.values['border.Bottom'].Value,-1,'Explicit no border takes precedence');
 assert.equal(f.read().regions.firstRow.own['border.Bottom'].Value,-1);
});

test('PR39 unrelated page-style edits preserve deliberate direct widths throughout the chain',()=>{
 for(const inherited of [false,true]){
  const f=widthFixture(),owner=inherited?f.addBase():f.native;
  if(inherited)f.native.BasedOn='table-base';
  owner.TablePr.TableW=f.measurement(3,100);owner.TablePr.TableLayout=1;
  f.child('derived','table-test');const tables=[f.table(),f.table('derived')],widths=tables.map(t=>t.Pr.TableW);
  const result=f.apply({wholeTable:{textColor:{hex:'#123456'}}});assert.equal(result.saved,true,result.error);
  tables.forEach((t,i)=>{assert.equal(t.Pr.TableW,widths[i]);assert.equal(t.Pr.TableLayout,0);});assert.equal(f.history.length,0);
 }
});

test('PR39 comparison retains original width and layout in the rejected property revision',async()=>{
 const f=widthFixture(),table=f.table();f.native.TablePr.TableW=f.measurement(3,100);f.native.TablePr.TableLayout=1;
 table.TableStyle='old';table.Get_TableStyle=()=>table.TableStyle;
 table.Set_TableStyle=nativeFunction(tableSource,'CTable.prototype.Set_TableStyle =',f.c);
 table.Pr.Is_Equal=()=>false;
 table.Get_TableLook=()=>null;table.Set_TableLook=()=>{};table.Set_Pr=pr=>{table.Pr=pr;};
 const oldWidth=table.Pr.TableW.Copy(),oldLayout=table.Pr.TableLayout;
 const comparison=await readFile(new URL('../validation/sources/sdkjs/word/Editor/Comparison.js',import.meta.url),'utf8');
 const start=comparison.indexOf('CDocumentComparison.prototype.applyChangesToTablePr ='),body=comparison.indexOf('function',start),end=comparison.indexOf('CDocumentComparison.prototype.applyChangesToTable =',body);
 const apply=vm.runInContext('('+comparison.slice(body,end).trim()+')',f.c);
 const revised=new f.c.CTablePr();revised.TableW=f.measurement(1,71);revised.TableLayout=1;
 apply.call({options:{formatting:true},copyStyleById:id=>id,getReviewInfo:()=>({})},{element:table,partner:{element:{Pr:revised,TableStyle:'table-test',Get_TableLook:()=>null}}});
 assert.equal(table.Pr.PrChange.TableW?.Type,oldWidth.Type);assert.equal(table.Pr.PrChange.TableW?.W,oldWidth.W);assert.equal(table.Pr.PrChange.TableLayout,oldLayout);
});

test('PR39 native width inheritance only releases pct 100 autofit styles',()=>{
 for(const [type,width,layout] of [[1,71,1],[3,75,1],[0,0,1],[3,100,0],[3,100,1]]){
  const f=widthFixture(),base=f.addBase(),table=f.table();f.native.BasedOn='table-base';base.TablePr.TableW=f.measurement(type,width);base.TablePr.TableLayout=layout;
  const original=table.Pr.TableW;table.private_InheritStyleWidth();
  assert.equal(table.Pr.TableW,type===3&&width===100&&layout===1?undefined:original,`${type}/${width}/${layout}`);
 }
});

test('PR39 default cell margins reject inherited DOCX-lossy declarations before mutation',()=>{
 for(const key of ['cellMargins','margins']){
  const f=fixture(),base=f.addBase();f.native.BasedOn='table-base';base.TableFirstRow.TableCellPr.TableCellMar={Left:f.measurement(1,4)};
  const result=f.apply({firstRow:{[key]:'default'}});assert.match(result.error||'',/Não é preservado ao salvar em DOCX/);assert.deepEqual(f.writes,[]);
 }
});

test('PR39 regional partial border edits preserve the same table-edge fallback shown by the reader',()=>{
 for(const spacing of [undefined,2])for(const area of ['firstRow','lastRow','firstColumn','lastColumn','bandedRow','bandedColumn','topLeftCell','bottomRightCell'])for(const side of ['Top','Bottom','Left','Right']){
  const f=fixture(),base=f.addBase();f.native.BasedOn='table-base';base.TablePr.TableCellSpacing=spacing;
  for(const [i,s] of ['Top','Bottom','Left','Right','InsideH','InsideV'].entries()){const b=new f.c.CDocumentBorder();b.Value=1;b.Size=(i+1)*.3;b.Space=3;base.TablePr.TableBorders[s]=b;}
  const before=f.read().regions[area].values['border.'+side];
  assert.equal(f.apply({[area]:{['border.'+side]:{paint:{hex:'#123456'}}}}).saved,true);
  const after=f.read().regions[area].own['border.'+side];assert.equal(after.Size,before.Size,area+side);assert.equal(after.Space,before.Space);assert.equal(after.Value,before.Value);
 }
});
test('a table style change recomputes the native table grid as reopening does',()=>{
 const pick=name=>{const start=tableSource.indexOf('CTable.prototype.'+name+' = function');assert.ok(start>=0,name);const body=tableSource.indexOf('function',start),end=tableSource.indexOf('\n};',body);return tableSource.slice(body,end+2);};
 const grids=[],ids=new Proxy({},{get:(_,name)=>name});
 const context=vm.createContext({AscDFH:ids,AscCommon:{History:{Add_RecalcTableGrid:id=>grids.push(id)}}});
 const refresh=vm.runInContext('('+pick('Refresh_RecalcData')+')',context);
 const table={Parent:{},Content:[],RecalcInfo:{TableGrid:false,Recalc_AllCells(){},RecalcBorders(){}},Recalc_CompiledPr(){},Get_Id:()=> 'table-1',Refresh_RecalcData2(){},
  private_UpdateTableGrid:vm.runInContext('('+pick('private_UpdateTableGrid')+')',context)};
 // Apply, undo, redo and remote changes all reach the table through this native refresh.
 refresh.call(table,{Type:'historyitem_Table_TableStyle'});
 assert.equal(table.RecalcInfo.TableGrid,true,'A style width change must rebuild the grid without reopening');
 assert.deepEqual(grids,['table-1']);
});

test('table font preparation is read-only and apply registers each family once across regions',()=>{
 const f=fixture(),registered=[],create=f.api.CreateTextPr;
 f.api.CreateTextPr=()=>({...create(),SetFontFamily:name=>registered.push(name)});
 const changes={wholeTable:{fontFamily:'New Family'},firstRow:{fontFamily:'New Family'}};
 f.native.TextPr.RFonts.EastAsia={Name:'Imported'};f.native.TableFirstRow.TextPr.RFonts.CSTheme='minorBidi';
 assert.equal(f.run(changes).validated,true);assert.deepEqual(registered,[]);assert.deepEqual(f.writes,[]);
 assert.equal(f.run(changes,true).prepared,true);assert.deepEqual(registered,[]);assert.deepEqual(f.writes,[]);
 const invalid=f.run({...changes,lastRow:{fontSize:-1}});assert.ok(invalid.error);assert.deepEqual(registered,[]);
 const result=f.apply(changes);assert.equal(result.saved,true,result.error);assert.deepEqual(registered,['New Family']);
 assert.equal(f.native.TextPr.RFonts.EastAsia.Name,'Imported');assert.equal(f.native.TableFirstRow.TextPr.RFonts.CSTheme,'minorBidi');
 for(const field of ['TableWholeTable','TableFirstRow'])for(const slot of ['Ascii','HAnsi'])assert.equal(f.native[field].TextPr.RFonts[slot].Name,'New Family');
});

});
