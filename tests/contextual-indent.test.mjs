import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
async function fixture() {
 const props=new Map();const styles=new Map();const doc={CustomProperties:{getAllProperties:()=>[...props].map(([name,value])=>({name,asc_getName:()=>name,asc_getValue:()=>value})),AddProperty:(name,type,value)=>props.set(name,value)},GetStyles:()=>({Get:id=>styles.get(id),Style:Object.fromEntries(styles)}),GetAllParagraphs:()=>ps};
 class Paragraph {constructor(id,style,parent=doc,raw){Object.assign(this,{id,style,Parent:parent,Pr:{Ind:{FirstLine:raw}},CompiledPr:{NeedRecalc:false},dirty:0});}GetLogicDocument(){return doc}Get_DocumentPrev(){return this.DocumentPrev}GetParaId(){return this.id}SetParaId(id){this.id=id}Style_Get(){return this.style}Refresh_RecalcData2(){this.dirty++}}
 const style=(id,name)=>{const s={Get_Id:()=>id,Get_Type:()=>1,Name:name,NoIndentAfter:false,Set_NoIndentAfter(value){this.NoIndentAfter=value}};styles.set(id,s);return s};style('title','Título');style('body','Corpo');style('other','Outro título');
 const ps=[new Paragraph(1,'title'),new Paragraph(2,'body'),new Paragraph(3,'body'),new Paragraph(4,'other'),new Paragraph(5,'body',doc,19.05)];ps.forEach((p,i)=>p.DocumentPrev=ps[i-1]);
 let off=0;const AscWord={Paragraph};const context={window:null,AscWord,AscCommon:{History:{TurnOff(){off++},TurnOn(){off--}},c_oVariantTypes:{vtLpwstr:31}},WeakMap,Map,Set,JSON,Object,Number,Error};context.window=context;
 vm.runInNewContext(await readFile(new URL('../extensions/contextual-indent/engine.js',import.meta.url),'utf8'),context);
 const engine=AscWord.ContextualFirstLine;engine.restore(doc,{});
 return {doc,props,styles,ps,Paragraph,engine,off:()=>off};
}
test('rule affects only immediate paragraph in the same flow, without replacing style or raw indent',async()=>{
 const {doc,ps,engine}=await fixture();engine.set(doc,'title',true);
 assert.equal(engine.applies(ps[1]),true);assert.equal(engine.applies(ps[2]),false);assert.equal(ps[1].style,'body');assert.equal(ps[1].Pr.Ind.FirstLine,undefined);
 const copy={Ind:{FirstLine:12.7}};engine.project(ps[1],copy);assert.equal(copy.Ind.FirstLine,0);
 // A hanging indent (numbered headings) is not a first-line indent: keep it.
 const hanging={Ind:{FirstLine:-12.7}};engine.project(ps[1],hanging);assert.equal(hanging.Ind.FirstLine,-12.7);
 ps[1].Parent={};assert.equal(engine.applies(ps[1]),false);
});
test('renaming a marked style and creating a new style with the old name never moves the rule',async()=>{
 const {doc,styles,ps,engine}=await fixture();engine.set(doc,'title',true);styles.get('title').Name='Novo nome';styles.set('replacement',{Name:'Título',Get_Id:()=> 'replacement',Get_Type:()=>1});
 assert.equal(engine.enabled(doc,'title'),true);assert.equal(engine.enabled(doc,'replacement'),false);assert.equal(engine.applies(ps[1]),true);
});
test('multiple styles can be marked and unmarked independently',async()=>{
 const {doc,ps,engine}=await fixture();engine.set(doc,'title',true);engine.set(doc,'other',true);engine.set(doc,'title',false);
 assert.equal(engine.applies(ps[1]),false);assert.equal(engine.applies(ps[4]),true);assert.equal(ps[4].Pr.Ind.FirstLine,19.05);
});
test('export preserves raw values and IDs, writes only style metadata and leaves history balanced',async()=>{
 const {doc,ps,props,engine,off}=await fixture();ps[1].id=undefined;ps[4].id=1;engine.set(doc,'title',true);engine.set(doc,'other',true);engine.prepare(doc);
 assert.equal(ps[1].id,undefined);assert.equal(ps[4].id,1);assert.equal(off(),0);
 assert.equal(props.has(engine.names.originals),false);assert.deepEqual(JSON.parse(props.get(engine.names.rules)),{version:3,styles:[{id:'body',value:false},{id:'other',value:true},{id:'title',value:true}]});assert.equal(ps[4].Pr.Ind.FirstLine,19.05);
});
test('reopen remaps stored style identities independently of names and restores direct indentation',async()=>{
 const {doc,ps,props,styles,engine}=await fixture();props.set(engine.names.rules,JSON.stringify({version:1,styles:['old-id']}));props.set(engine.names.originals,JSON.stringify({version:1,paragraphs:{'2':null,'5':19.05}}));ps[1].Pr.Ind.FirstLine=0;ps[4].Pr.Ind.FirstLine=0;
 engine.restore(doc,{'old-id':{style:styles.get('title')}});
 assert.equal(engine.enabled(doc,'title'),true);assert.equal(ps[1].Pr.Ind.FirstLine,undefined);assert.equal(ps[4].Pr.Ind.FirstLine,19.05);assert.equal(engine.applies(ps[1]),true);
});
test('undo of the native style field is observed without a second metadata cache',async()=>{
 const {doc,ps,styles,engine}=await fixture();engine.set(doc,'title',true);styles.get('title').Set_NoIndentAfter(false);
 assert.equal(engine.applies(ps[1]),false);assert.equal(ps[1].Pr.Ind.FirstLine,undefined);
});
test('unknown metadata versions fail before any legacy raw values are restored',async()=>{
 const {doc,ps,props,engine}=await fixture();props.set(engine.names.rules,JSON.stringify({version:99,styles:['title']}));ps[1].Pr.Ind.FirstLine=0;
 assert.throws(()=>engine.restore(doc,{}),/version/i);assert.equal(ps[1].Pr.Ind.FirstLine,0);
});
