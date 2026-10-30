import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
async function model(){
 const props=new Map(),styles=new Map(),ps=[];let scans=0,historyDepth=0;
 const doc={CustomProperties:{getAllProperties:()=>[...props].map(([name,value])=>({asc_getName:()=>name,asc_getValue:()=>value})),AddProperty:(n,t,v)=>props.set(n,v),RemoveProperty:i=>props.delete([...props.keys()][i])},GetStyles:()=>({Get:id=>styles.get(id),Style:Object.fromEntries(styles),Get_Default_Paragraph:()=> 'body'}),GetAllParagraphs:()=>{scans++;return ps}};
 class Paragraph{constructor(id,style,raw){this.id=id;this.style=style;this.Parent=doc;this.Pr={Ind:{FirstLine:raw}};this.CompiledPr={NeedRecalc:false};ps.push(this)}GetLogicDocument(){return doc}Get_DocumentPrev(){return ps[ps.indexOf(this)-1]}GetParaId(){return this.id}Style_Get(){return this.style}}
 function style(id,name){const s={Name:name,NoIndentAfter:false,Get_Id:()=>id,Get_Type:()=>1,Set_NoIndentAfter(v){this.NoIndentAfter=v}};styles.set(id,s);return s}
 const title=style('title','Título'),body=style('body','Corpo');new Paragraph(1,'title');new Paragraph(2,'body');new Paragraph(3,'body',19.05);
 const context={AscWord:{Paragraph},AscCommon:{History:{TurnOff(){historyDepth++},TurnOn(){historyDepth--}},c_oVariantTypes:{vtLpwstr:31}},WeakMap,Map,Set,Object,Number,JSON,Error};context.window=context;vm.runInNewContext(await readFile(new URL('../extensions/contextual-indent/engine.js',import.meta.url),'utf8'),context);return{engine:context.AscWord.ContextualFirstLine,doc,ps,props,styles,title,body,scans:()=>scans,historyDepth:()=>historyDepth};
}
test('marking uses the native style field and undo of that field immediately changes the following paragraph',async()=>{const m=await model();m.engine.set(m.doc,'title',true);assert.equal(m.title.NoIndentAfter,true);assert.equal(m.engine.applies(m.ps[1]),true);m.title.NoIndentAfter=false;assert.equal(m.engine.applies(m.ps[1]),false)});
test('revision 3 serialization leaves raw indentation and paragraph IDs intact without a paragraph scan or snapshot',async()=>{const m=await model();m.engine.set(m.doc,'title',true);const scans=m.scans();m.engine.prepare(m.doc);assert.equal(m.scans(),scans);assert.equal(m.ps[1].Pr.Ind.FirstLine,undefined);assert.equal(m.ps[1].GetParaId(),2);assert.equal(m.props.has(m.engine.names.originals),false);assert.deepEqual(JSON.parse(m.props.get(m.engine.names.rules)),{version:3,styles:[{id:'body',value:false},{id:'title',value:true}]});assert.equal(m.historyDepth(),0)});
test('serialization after deleting and undoing a marked style follows native style membership',async()=>{const m=await model();m.engine.set(m.doc,'title',true);m.engine.prepare(m.doc);m.styles.delete('title');m.engine.prepare(m.doc);assert.deepEqual(JSON.parse(m.props.get(m.engine.names.rules)).styles,[{id:'body',value:false}]);m.styles.set('title',m.title);m.engine.prepare(m.doc);assert.deepEqual(JSON.parse(m.props.get(m.engine.names.rules)).styles,[{id:'body',value:false},{id:'title',value:true}])});
test('revision 2 import remaps the style rule but never overwrites a direct indentation edited by another engine',async()=>{const m=await model();m.props.set(m.engine.names.rules,JSON.stringify({version:2,styles:['foreign']}));m.ps[1].Pr.Ind.FirstLine=25.4;m.engine.restore(m.doc,{foreign:{style:m.title}});assert.equal(m.title.NoIndentAfter,true);assert.equal(m.ps[1].Pr.Ind.FirstLine,25.4);m.engine.set(m.doc,'title',false);assert.equal(m.ps[1].Pr.Ind.FirstLine,25.4)});
test('legacy migration preserves a nonzero manual edit instead of applying an older raw snapshot',async()=>{const m=await model();m.props.set(m.engine.names.rules,JSON.stringify({version:1,styles:['foreign']}));m.props.set(m.engine.names.originals,JSON.stringify({version:1,paragraphs:{'2':null}}));m.ps[1].Pr.Ind.FirstLine=25.4;m.engine.restore(m.doc,{foreign:{style:m.title}});assert.equal(m.ps[1].Pr.Ind.FirstLine,25.4);assert.equal(m.title.NoIndentAfter,true)});
test('stale legacy style IDs do not prevent document opening or attach a rule by name',async()=>{const m=await model();m.props.set(m.engine.names.rules,JSON.stringify({version:1,styles:['deleted']}));m.engine.restore(m.doc,{});assert.equal(m.title.NoIndentAfter,false);assert.equal(m.ps[1].Pr.Ind.FirstLine,undefined)});


test('native contextual rule inherits through bases, preserves explicit false, and restores absence',async()=>{
 const m=await model();m.title.NoIndentAfter=true;
 const child={NoIndentAfter:undefined,BasedOn:'title',Get_Id:()=> 'child',Get_Type:()=>1,Set_NoIndentAfter(v){this.NoIndentAfter=v}};m.styles.set('child',child);
 assert.equal(m.engine.enabled(m.doc,'child'),true);
 m.engine.set(m.doc,'child',false);assert.equal(m.engine.enabled(m.doc,'child'),false);
 m.engine.set(m.doc,'child',null);assert.equal(child.NoIndentAfter,undefined);assert.equal(m.engine.enabled(m.doc,'child'),true);
 m.title.NoIndentAfter=false;assert.equal(m.engine.enabled(m.doc,'child'),false);
 child.BasedOn='child';assert.equal(m.engine.enabled(m.doc,'child'),false);
});
test('revision 3 restores own false and true while an absent definition continues inheriting',async()=>{
 const m=await model();m.title.NoIndentAfter=true;m.body.BasedOn='title';
 m.props.set(m.engine.names.rules,JSON.stringify({version:3,styles:[{id:'oldTitle',value:true}]}));
 m.engine.restore(m.doc,{oldTitle:{style:m.title},oldBody:{style:m.body}});
 assert.equal(m.body.NoIndentAfter,undefined);assert.equal(m.engine.enabled(m.doc,'body'),true);
 m.engine.set(m.doc,'body',false);m.engine.prepare(m.doc);
 assert.deepEqual(JSON.parse(m.props.get(m.engine.names.rules)),{version:3,styles:[{id:'body',value:false},{id:'title',value:true}]});
});
test('legacy documents materialize their old false definitions instead of changing them into inheritance',async()=>{
 const m=await model();m.title.NoIndentAfter=true;m.body.NoIndentAfter=undefined;m.body.BasedOn='title';
 m.engine.restore(m.doc,{oldTitle:{style:m.title},oldBody:{style:m.body}});
 assert.equal(m.body.NoIndentAfter,false);assert.equal(m.engine.enabled(m.doc,'body'),false);
});
