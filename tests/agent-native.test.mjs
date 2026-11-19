import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { fingerprint } from '../shared/agent-fingerprint.mjs';
const { nativeBundle } = await import('../extensions/agent-editor/build.mjs').catch(()=>({}));
const { mergedCells } = await import('../shared/agent-table.mjs').catch(()=>({}));

async function context() {
  assert.equal(typeof nativeBundle,'function','O executor nativo precisa existir');
  const paragraphs=[{text:'Texto inicial',bold:true,id:'p1'},{text:'Preservado',bold:false,id:'p2'}];
  const wrap=p=>({GetClassType:()=> 'paragraph',GetInternalId:()=>p.id,GetText:()=>p.text+(p.inCell?'\t':''),GetParentTableCell:()=>p.inCell?{}:null,
    ToJSON:()=>JSON.stringify({type:'paragraph',content:[{type:'run',content:[p.text],footnotes:[],endnotes:[],textPr:{bold:p.bold}},{type:'endRun',content:[]}]}),
    GetElementsCount:()=>1,GetElement:()=>({GetClassType:()=> 'run'}),
  });
  const document={GetElement:i=>paragraphs[i] ? wrap(paragraphs[i]):null,GetElementsCount:()=>paragraphs.length,GetRangeBySelect:()=>null,GetFootnotesFirstParagraphs:()=>[],GetEndNotesFirstParagraphs:()=>[]};
  const scope={agentRequest:{epoch:'epoch',deadline:Date.now()+5000,request:{type:'read'}}};
  const ctx=vm.createContext({window:{},Api:{GetDocument:()=>document},Asc:{scope},TextEncoder,DataView,Uint8Array,Int32Array});
  vm.runInContext(await nativeBundle(),ctx);
  return {ctx,paragraphs,scope};
}

test('native reads expose guarded targets without rewriting the document', async()=>{
  const {ctx,paragraphs}=await context();
  const before=JSON.stringify(paragraphs);
  const result=ctx.window.agentNativeQuery();
  assert.equal(result.data.blocks[0].text,'Texto inicial');
  assert.equal(result.data.blocks[0].target.epoch,'epoch');
  assert.match(result.data.blocks[0].target.fingerprint,/^[a-f0-9]{64}$/);
  assert.equal(result.data.blocks[0].protected,false,'O marcador final nativo não é um objeto protegido');
  assert.equal(JSON.stringify(paragraphs),before);
});

test('a table cell separator is not editable text; isolated restart cells are not merged',async()=>{
  const {ctx,paragraphs}=await context();paragraphs[0].inCell=true;
  assert.equal(ctx.window.agentNativeQuery().data.blocks[0].text,'Texto inicial');
  assert.equal(typeof mergedCells,'function');
  assert.equal(mergedCells({rows:[{cells:[{vMerge:'restart'}]}]}),false);
  assert.equal(mergedCells({rows:[{cells:[{vMerge:'continue'}]}]}),true);
  assert.equal(mergedCells({rows:[{cells:[{gridSpan:2}]}]}),true);
});

test('native mutations reject stale targets and expired dispatch before touching content', async()=>{
  const {ctx,paragraphs,scope}=await context();
  const target=JSON.parse(JSON.stringify(ctx.window.agentNativeQuery().data.blocks[0].target));
  paragraphs[0].bold=false;
  scope.agentRequest={epoch:'epoch',deadline:Date.now()+5000,request:{type:'text.delete',target,start:0,end:1}};
  assert.equal(ctx.window.agentNativeText().error.code,'STALE_TARGET');
  assert.equal(paragraphs[0].text,'Texto inicial');
  scope.agentRequest.deadline=0;
  assert.equal(ctx.window.agentNativeText().error.code,'EXPIRED');
  assert.equal(paragraphs[1].text,'Preservado');
});

test('search resumes after the last occurrence inside a paragraph instead of repeating the same page',async()=>{
  const {ctx,paragraphs,scope}=await context();paragraphs[0].text='A A A';
  scope.agentRequest.request={type:'search',text:'A',limit:2};
  const first=ctx.window.agentNativeQuery().data;
  assert.deepEqual(JSON.parse(JSON.stringify(first.results.map(item=>item.start))),[0,2]);
  assert.equal(typeof first.next,'object');
  scope.agentRequest.request={type:'search',text:'A',limit:2,...first.next};
  const next=ctx.window.agentNativeQuery().data;
  assert.deepEqual(JSON.parse(JSON.stringify(next.results.map(item=>item.start))),[4]);
});

test('a refused native mutation is rejected without inventing a changed document',async()=>{
  const {ctx}=await context();
  vm.runInContext(await readFile(new URL('../extensions/agent-editor/native-common.js',import.meta.url),'utf8'),ctx);
  const refused=vm.runInContext('(()=>{const c=agentContext(Api,Asc.scope.agentRequest);try{c.mutate(()=>false);}catch(error){return c.error(error);}})()',ctx);
  assert.equal(refused.changed,false);assert.equal(refused.execution,'rejected');
});

test('applying a character style changes the text properties and preserves the paragraph style',async()=>{
  const paragraph={style:'Normal',characterStyle:null};
  const style={GetType:()=> 'run'};
  const context={request:{type:'style.apply',name:'Ênfase',start:0,end:4},target:()=>paragraph,
    document:{GetStyle:()=>style},kind:()=> 'paragraph',range:()=>({SetStyle:()=>{paragraph.style='Ênfase';return true;},SetTextPr:properties=>{paragraph.characterStyle=properties.style;return true;}}),
    api:{CreateTextPr:()=>({SetStyle(value){this.style=value;}})},mutate:fn=>fn(),finish:()=>({}),fail:(_code,message)=>{throw Error(message);}};
  const ctx=vm.createContext({context});
  vm.runInContext(await readFile(new URL('../extensions/agent-editor/native-text.js',import.meta.url),'utf8'),ctx);
  vm.runInContext('agentText(context)',ctx);
  assert.equal(paragraph.style,'Normal');assert.equal(paragraph.characterStyle,style);
});

test('read and search report hyperlink text and paragraph-relative UTF-16 positions', async()=>{
  const {ctx,scope}=await context();
  const doc=ctx.Api.GetDocument();
  const hyperlink={GetClassType:()=> 'hyperlink',GetElementsCount:()=>1,
    GetElement:()=>({GetClassType:()=> 'run',GetText:()=> 'fonte'}),
    GetLinkedText:()=>'',GetScreenTipText:()=> 'Dica',ToJSON:()=> '{"type":"hyperlink","anchor":"referencia"}'};
  const paragraph={GetClassType:()=> 'paragraph',GetText:()=> '🌳: fonte',GetElementsCount:()=>2,
    GetElement:i=>i===0?{GetClassType:()=> 'run',GetText:()=> '🌳: '}:hyperlink,
    ToJSON:()=> '{"type":"paragraph","content":[{"type":"hyperlink"}]}'};
  const get=doc.GetElement;doc.GetElement=i=>i===0?paragraph:get(i);
  const first=ctx.window.agentNativeQuery().data.blocks[0];
  const links=JSON.parse(JSON.stringify(first.links));
  assert.deepEqual(links,[{start:4,end:9,url:'#referencia',text:'fonte',screenTip:'Dica'}]);
  for(const [text,expected]of [['ont',links],['🌳',[]]]) {
    scope.agentRequest.request={type:'search',text};
    assert.deepEqual(JSON.parse(JSON.stringify(ctx.window.agentNativeQuery().data.results[0].links)),expected);
  }
  scope.agentRequest.request={type:'read',offset:9};
  assert.equal(ctx.window.agentNativeQuery().data.blocks[0].links.length,0);
  paragraph.GetText=()=> 'conteúdo opaco 🌳: fonte';
  scope.agentRequest.request={type:'read'};
  assert.equal(ctx.window.agentNativeQuery().data.blocks[0].linksComplete,false);
});
