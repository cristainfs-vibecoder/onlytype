import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
const commands=await readFile(new URL('../extensions/style-editor/plugin/commands.js',import.meta.url),'utf8');
const source=await readFile(new URL('../validation/sources/sdkjs/word/Editor/Styles.js',import.meta.url),'utf8');
const spacing=await readFile(new URL('../validation/sources/sdkjs/word/Editor/Styles/para-spacing.js',import.meta.url),'utf8');
const features=await readFile(new URL('../validation/sources/sdkjs/common/FontFeatures.js',import.meta.url),'utf8');
const builderSource=await readFile(new URL('../validation/sources/sdkjs/word/apiBuilder.js',import.meta.url),'utf8');
const tableSource=await readFile(new URL('../validation/sources/sdkjs/word/Editor/Table.js',import.meta.url),'utf8');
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
 Object.assign(c,{tblwidth_Auto:0,tblwidth_Mm:1,tblwidth_Nil:2,tblwidth_Pct:3});
 vm.runInContext(builderFunction('function private_Twips2MM(')+'\n'+builderFunction('function private_GetTableMeasure('),c);
 const marginSetters=Object.fromEntries(['Left','Right'].map(side=>['SetCellMargin'+side,vm.runInContext('('+builderFunction('ApiTableCellPr.prototype.SetCellMargin'+side+' =')+')',c)]));
 Object.assign(c,{styletype_Paragraph:1,styletype_Character:2,styletype_Table:3,styletype_Numbering:4,private_GetWordLogicDocument:()=>null});
 Object.assign(c.AscWord,{styletype_Paragraph:1,styletype_Character:2,styletype_Table:3,styletype_Numbering:4});
 const fields=['TableWholeTable','TableFirstRow','TableLastRow','TableFirstCol','TableLastCol','TableBand1Horz','TableBand2Horz','TableBand1Vert','TableBand2Vert','TableTLCell','TableTRCell','TableBLCell','TableBRCell'];
 const native=new c.CTableStylePr();native.Get_Id=()=>'table-test'; for(const f of fields)native[f]=new c.CTableStylePr();
 native.Id='table-test';native.Type=3;native.BasedOn=null;native.Get_Type=()=>3;
 native.TextPr.FontFeatures='ss02=3';native.TextPr.Bold=true;native.TableFirstRow.TextPr.Bold=true;native.TableLastRow.TextPr.Italic=true;
 const writes=[];for(const f of [...fields,'TextPr','TablePr','TableCellPr'])native['Set_'+f]=value=>{native[f]=value;writes.push(f);};
 const style={GetName:()=> 'Table',SetTextPr:value=>native.Set_TextPr(value.TextPr),Style:native,GetType:()=> 'table',ToJSON:()=>JSON.stringify({styleId:'table-test',basedOn:native.BasedOn}),GetTextPr:()=>({TextPr:native.TextPr.Copy()}),GetParaPr:()=>({ParaPr:native.ParaPr.Copy()})};
 const stylesByName={Table:style};
 const method=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start))).trim().replace(/^[A-Za-z_]+\s*:\s*/,'').replace(/,\s*$/,'');
 const registry={Style:{'table-test':native},Default:new c.CTableStylePr(),Get(id){return this.Style[id];},Get_Pr:vm.runInContext('('+method('    Get_Pr : function(','    Get_Next : function(')+')',c),Internal_Get_Pr:vm.runInContext('('+method('    Internal_Get_Pr : function(','    Document_Get_AllFontNames : function')+')',c)};
 const logic={GetStyles:()=>registry,GetNumbering:()=>({Num:{},GetNum(){}}),Get_Theme:()=>({}),Get_ColorMap:()=>({})};
 const fill=(role,mods=[])=>({fill:{color:{color:{id:role},Mods:{Mods:mods}}},check(){},getRGBAColor:()=>({R:79,G:129,B:189}),createDuplicate(){return fill(this.fill.color.color.id,this.fill.color.Mods.Mods.map(v=>({...v})));}});
 const wrap=text=>({TextPr:text,SetColor(value){this.TextPr.Color=value.role===undefined?new c.CDocumentColor(...value.rgb,value.auto):undefined;this.TextPr.Unifill=value.role===undefined?undefined:fill(value.role,value.tint>0?[{name:'lumMod',val:Math.round((1-value.tint)*100000)},{name:'lumOff',val:Math.round(value.tint*100000)}]:value.tint<0?[{name:'lumMod',val:Math.round((1+value.tint)*100000)}]:[]);},SetShd(){this.TextPr.Shd=new c.CDocumentShd();this.TextPr.Shd.Value=0;}});
 let created;const tables=[];
 const api={GetDocument:()=>({Document:logic,GetStyle:name=>stylesByName[name],GetAllStyles:()=>Object.values(stylesByName),GetAllTables:()=>tables,CreateStyle:()=>{const target=new c.CTableStylePr();Object.assign(target,{Id:'copy',Type:3,BasedOn:null,Get_Id:()=> 'copy',Get_Type:()=>3});registry.Style.copy=target;for(const field of [...fields,'TablePr','TableCellPr','TableRowPr'])target['Set_'+field]=value=>{target[field]=value;};created={GetName:()=>'Copy',GetType:()=>'table',ToJSON:()=>'{"styleId":"copy"}',Style:target,SetBasedOn:base=>{target.BasedOn=base.Style.Get_Id();},SetTextPr:value=>{target.TextPr=value.TextPr;},SetParaPr:value=>{target.ParaPr=value.ParaPr;}};return created;}}),CreateTextPr:()=>wrap(new c.CTextPr()),CreateParaPr:()=>({ParaPr:new c.CParaPr(),SetBottomBorder(){this.ParaPr.Brd.Bottom=new c.CDocumentBorder();this.ParaPr.Brd.Bottom.Size=.176;}}),CreateTableCellPr:()=>({CellPr:new c.CTableCellPr(),private_OnChange(){},...marginSetters}),ThemeColor:(role,tint=0)=>({role:{accent1:0,accent2:1,accent3:2}[role],tint}),Color:(...args)=>({rgb:args[0]==='auto'?[0,0,0]:args,auto:args[0]==='auto'})};
 const run=(tableChanges,preview=false,changes={})=>vm.runInNewContext(commands+'\nwriteStyle(Api,Asc.scope)',{Api:api,Asc:{scope:{styleName:'Table',styleChanges:{...changes,tableChanges},stylePreview:preview}},AscWord:c.AscWord});
 const apply=tableChanges=>vm.runInNewContext(commands+'\nwriteStyle()', {Api:api,Asc:{scope:{styleName:'Table',styleChanges:{tableChanges}}}});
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
 for(const patch of [{unknown:{bold:true}},{firstRow:{bold:'false'}},{firstRow:{fontSize:12}},{firstRow:{margins:-1}}])assert.ok(f.apply(patch).error);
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
