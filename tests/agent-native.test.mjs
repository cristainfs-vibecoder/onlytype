import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { MAX_RESPONSE, validateRequest } from '../shared/agent-contract.mjs';
import { fingerprint } from '../shared/agent-fingerprint.mjs';
import { textSlices, runItemText } from '../shared/agent-range.mjs';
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

test('text edits reject a mismatched paragraph layout before interpreting its offsets',async()=>{
  const run={GetClassType:()=> 'run',ToJSON:()=> '{"content":["A"]}'};
  const object={GetClassType:()=> 'paragraph',GetElementsCount:()=>1,GetElement:()=>run,GetText:()=> 'AB',ToJSON:()=> '{"content":[{"type":"run","content":["A"]}]}'};
  const ctx=vm.createContext({textSlices,runItemText,object});
  vm.runInContext(await readFile(new URL('../extensions/agent-editor/native-common.js',import.meta.url),'utf8'),ctx);
  assert.throws(()=>vm.runInContext("agentContext({GetDocument:()=>({})},{deadline:Date.now()+5000}).textRange(object,0,2)",ctx),
    error=>error.code==='PROTECTED_CONTENT'&&error.message==='A estrutura do parágrafo impede localizar este intervalo com segurança.');
});

test('text layout uses paragraph JSON even if standalone run serialization fails',async()=>{
  const elements=[{GetClassType:()=> 'run',ToJSON:()=> '{"content":["A"]}'},
    {GetClassType:()=> 'unsupported'},
    {GetClassType:()=> 'run',ToJSON:()=>{throw Error('opaque');},GetText:()=> 'B'},
    {GetClassType:()=> 'hyperlink',GetElementsCount:()=>1,GetElement:()=>({GetText:()=> 'link'})}];
  const object={GetClassType:()=> 'paragraph',GetElementsCount:()=>elements.length,GetElement:i=>elements[i],GetText:()=> 'ABlink',
    ToJSON:()=> '{"content":[{"type":"run","content":["A"]},{"type":"run","content":["B"]},{"type":"hyperlink"}]}'};
  const ctx=vm.createContext({textSlices,runItemText,object});
  vm.runInContext(await readFile(new URL('../extensions/agent-editor/native-common.js',import.meta.url),'utf8'),ctx);
  const call=(start,end)=>vm.runInContext(`agentContext({GetDocument:()=>({})},{deadline:Date.now()+5000}).textRange(object,${start},${end})`,ctx);
  assert.deepEqual(JSON.parse(JSON.stringify(call(0,1).slices)),[{element:0,from:0,to:1}]);
  assert.deepEqual(JSON.parse(JSON.stringify(call(1,2).slices)),[{element:2,from:0,to:1}]);
  assert.throws(()=>call(2,6),error=>error.code==='PROTECTED_CONTENT'&&/um hiperlink/.test(error.message));
  elements[2].Run={Content:[{},{}]};
  assert.throws(()=>call(1,2),error=>error.code==='PROTECTED_CONTENT'&&/um campo iniciado em outro parágrafo/.test(error.message));
  object.ToJSON=()=>{throw Error('opaque');};
  assert.throws(()=>call(0,1),error=>error.code==='PROTECTED_CONTENT'&&error.message==='A estrutura do parágrafo impede localizar este intervalo com segurança.');
});

test('text layout retains cross-run REF markers omitted by standalone run serialization',async()=>{
  const content=[{type:'run',content:['A ']},{type:'run',content:[{type:'fldChar',fldCharType:'begin'},{type:'instrText',instr:'REF _Ref9 \\n \\h '}]},
    {type:'run',content:[{type:'fldChar',fldCharType:'separate'}]},{type:'run',content:['3']},{type:'run',content:[{type:'fldChar',fldCharType:'end'}]},{type:'run',content:['.']}];
  const elements=content.map(run=>({GetClassType:()=> 'run',ToJSON:()=>JSON.stringify({...run,content:run.content.filter(item=>typeof item==='string')})}));
  const object={GetClassType:()=> 'paragraph',GetElementsCount:()=>elements.length,GetElement:i=>elements[i],GetText:()=> 'A 3.',ToJSON:()=>JSON.stringify({content})};
  const ctx=vm.createContext({textSlices,runItemText,object});
  vm.runInContext(await readFile(new URL('../extensions/agent-editor/native-common.js',import.meta.url),'utf8'),ctx);
  const call=(start,end)=>vm.runInContext(`agentContext({GetDocument:()=>({})},{deadline:Date.now()+5000}).textRange(object,${start},${end})`,ctx);
  assert.throws(()=>call(2,3),error=>error.code==='PROTECTED_CONTENT'&&/o campo REF _Ref9/.test(error.message));
  assert.deepEqual(JSON.parse(JSON.stringify(call(0,2).slices)),[{element:0,from:0,to:2}]);
  content.pop();
  assert.throws(()=>call(0,1),error=>error.code==='PROTECTED_CONTENT'&&/estrutura do parágrafo/.test(error.message));
});

test('text replacement remaps the old text after inserting, even when the run splits',async()=>{
  for(const split of [false,true]) {
    const values=['A🌳B','CD'],calls=[];
    const run=i=>({GetText:()=>values[i],GetRange:(from,to)=>({
      AddText:(text,position)=>{assert.equal(position,'before');const chars=Array.from(values[i]);
        // Track changes splits the host run into before/inserted/after runs.
        if(split)values.splice(i,1,chars.slice(0,from).join(''),text,chars.slice(from).join(''));
        else{chars.splice(from,0,...Array.from(text));values[i]=chars.join('');}
        calls.push('insert');},
      Delete:()=>{const chars=Array.from(values[i]);chars.splice(from,to-from);values[i]=chars.join('');calls.push([i,from,to]);}
    })});
    let mappings=0;
    const context={request:{type:'text.replace',start:1,end:5,text:'🌿\t\n'},target:()=>({GetElementsCount:()=>values.length,GetElement:run}),
      textRange:(object,start,end)=>{assert.equal(calls.length,mappings);mappings++;return textSlices(values.map(value=>({run:true,content:[value]})),start,end);},
      document:{},text:()=>values.join(''),mutate:fn=>fn(),finish:()=>({}),fail:(code,message)=>{throw Object.assign(Error(message),{code});}};
    const ctx=vm.createContext({context});
    vm.runInContext(await readFile(new URL('../extensions/agent-editor/native-text.js',import.meta.url),'utf8'),ctx);
    vm.runInContext('agentText(context)',ctx);
    assert.equal(values.join(''),'A🌿\t\nD');
    assert.equal(mappings,2);
    assert.deepEqual(calls,split?['insert',[3,0,1],[2,0,2]]:['insert',[1,0,1],[0,4,6]]);
  }
});

test('text edits reject unsupported controls before mapping or mutating',async()=>{
  const context={request:{type:'text.insert',offset:0},target:()=>({}),
    textRange:()=>assert.fail('must reject before mapping'),mutate:()=>assert.fail('must not mutate'),
    fail:(code,message)=>{throw Object.assign(Error(message),{code});}};
  const ctx=vm.createContext({context});
  vm.runInContext(await readFile(new URL('../extensions/agent-editor/native-text.js',import.meta.url),'utf8'),ctx);
  for(const text of ['\r','\0','\b','\v','\x1f','\x7f']) {
    context.request.text=text;
    assert.throws(()=>vm.runInContext('agentText(context)',ctx),error=>error.code==='INVALID_ARGUMENT'&&error.message==='O texto contém caracteres de controle não suportados.');
  }
});

test('text edits in a paragraph with no elements use the paragraph range',async()=>{
  for(const request of [{type:'text.insert',offset:0,text:'Texto'},{type:'text.replace',start:0,end:0,text:'Texto'},{type:'text.delete',start:0,end:0}]) {
  let value='';const object={GetElementsCount:()=>0};
  const context={request,target:()=>object,
    range:(paragraph,start,end)=>{assert.equal(paragraph,object);assert.equal(start,0);assert.equal(end,0);return {AddText:(text,position)=>{assert.equal(position,'before');value=text;}};},
    textRange:()=>assert.fail('no run exists'),mutate:fn=>fn(),finish:()=>({})};
  const ctx=vm.createContext({context});
  vm.runInContext(await readFile(new URL('../extensions/agent-editor/native-text.js',import.meta.url),'utf8'),ctx);
  vm.runInContext('agentText(context)',ctx);
  assert.equal(value,request.text||'');
  }
});

test('search continuation visits each paragraph once instead of rescanning earlier pages', async t => {
  const {ctx,paragraphs,scope}=await context();
  paragraphs.splice(0,paragraphs.length,...Array.from({length:10000},(_,i)=>({text:'match',id:'p'+i})));
  const doc=ctx.Api.GetDocument(),get=doc.GetElement;let visits=0,total=0,next={};
  doc.GetElement=i=>{visits++;return get(i);};
  do {
    const request={type:'search',text:'match',limit:50,...next};validateRequest(request,'query');scope.agentRequest.request=request;
    const result=ctx.window.agentNativeQuery();assert.equal(result.execution,'applied',JSON.stringify(result.error));
    total+=result.data.results.length;next=JSON.parse(JSON.stringify(result.data.next));
  } while(next);
  assert.equal(total,10000);t.diagnostic('paragraph visits: '+visits);assert.ok(visits<25000,'earlier pages must not be revisited');
});

function queryTree(ctx,roots,notes={}) {
  let id=0;
  const content=elements=>({GetElementsCount:()=>elements.length,GetElement:i=>elements[i],ToJSON:()=>JSON.stringify(elements.map(e=>e.ToJSON()))});
  const paragraph=text=>({GetClassType:()=> 'paragraph',GetInternalId:()=> 'tree-'+(++id),GetText:()=>text,
    GetElementsCount:()=>0,GetElement:()=>null,ToJSON:()=>JSON.stringify({type:'paragraph',content:[{type:'run',content:[text]}]})});
  // Native IDs are stable for each wrapper, including across continuation calls.
  const para=text=>{const p=paragraph(text),nativeId=p.GetInternalId();p.GetInternalId=()=>nativeId;return p;};
  const table=rows=>({GetClassType:()=> 'table',GetRowsCount:()=>rows.length,GetColumnsCount:()=>rows[0].length,
    GetText:()=>'',ToJSON:()=>JSON.stringify(rows.map(row=>row.map(c=>c.ToJSON()))),GetCell:(r,col)=>({GetContent:()=>rows[r][col]})});
  const document=ctx.Api.GetDocument();Object.assign(document,content(roots));
  for(const [kind,method] of [['footnote','GetFootnotesFirstParagraphs'],['endnote','GetEndNotesFirstParagraphs']])document[method]=()=> (notes[kind]||[]).map(note=>({GetParent:()=>note}));
  return {content,para,table};
}

test('search cursor continues through nested tables and notes and rejects changed references', async () => {
  const {ctx,scope}=await context(),roots=[],notes={footnote:[],endnote:[]},f=queryTree(ctx,roots,notes);
  roots.push(f.para('A A'),f.table([[f.content([f.para('A'),f.table([[f.content([f.para('A')])]])])]]),f.para('A'));
  notes.footnote.push(f.content([f.para('A')]));notes.endnote.push(f.content([f.para('A')]));
  const paths=[];let next={};
  do {
    scope.agentRequest.request={type:'search',text:'A',limit:1,...next};validateRequest(scope.agentRequest.request,'query');
    const result=ctx.window.agentNativeQuery();assert.equal(result.execution,'applied',JSON.stringify(result.error));
    paths.push(...JSON.parse(JSON.stringify(result.data.results.map(r=>[r.target.path,r.start]))));next=JSON.parse(JSON.stringify(result.data.next));
  }while(next);
  assert.deepEqual(paths,[[[0],0],[[0],2],[[1,'cell',0,0,0],0],[[1,'cell',0,0,1,'cell',0,0,0],0],[[2],0],[['footnote',0,0],0],[['endnote',0,0],0]]);
  scope.agentRequest.request={type:'search',text:'A',limit:1};const cursor=JSON.parse(JSON.stringify(ctx.window.agentNativeQuery().data.next));
  roots[0]=f.para('A changed');scope.agentRequest.request={type:'search',text:'A',...cursor};
  assert.equal(ctx.window.agentNativeQuery().error?.code,'STALE_TARGET');
  scope.agentRequest.epoch='reopened';assert.equal(ctx.window.agentNativeQuery().error?.code,'STALE_TARGET');
});

test('table pages respect UTF-8 response and cell budgets and expose every continuation', async () => {
  const {ctx,scope}=await context(),roots=[],f=queryTree(ctx,roots),long='😀\u0001'.repeat(4096);
  roots.push(f.table(Array.from({length:3},()=>Array.from({length:30},()=>f.content([f.para(long)])))));
  const target=JSON.parse(JSON.stringify(ctx.window.agentNativeQuery().data.blocks[0].target));
  const seen=[];let next={};let first;
  do {
    scope.agentRequest.request={type:'table',target,limit:3,...next};validateRequest(scope.agentRequest.request,'query');
    const result=ctx.window.agentNativeQuery();assert.equal(result.execution,'applied',JSON.stringify(result.error));
    assert.ok(Buffer.byteLength(JSON.stringify(result))<=MAX_RESPONSE-2048,'whole response must fit before transport');
    for(const cell of result.data.cells) {
      assert.ok(Buffer.byteLength(JSON.stringify(cell))<=8192,'per-cell byte limit');
      assert.ok(!/[\uD800-\uDFFF]/u.test(cell.blocks[0].text),'cell fragments must not split Unicode');
      assert.ok(cell.next,'long cells must expose read continuation');seen.push([cell.row,cell.column]);first??=cell;
    }
    next=result.data.next===null?null:typeof result.data.next==='number'?{from:result.data.next}:JSON.parse(JSON.stringify(result.data.next));
  }while(next);
  assert.equal(seen.length,90);assert.equal(new Set(seen.map(String)).size,90);
  let restored=first.blocks[0].text,cellNext=first.next;
  while(cellNext) {
    scope.agentRequest.request={type:'read',target:JSON.parse(JSON.stringify(first.target)),limit:1,...JSON.parse(JSON.stringify(cellNext))};
    validateRequest(scope.agentRequest.request,'query');const block=ctx.window.agentNativeQuery().data.blocks[0];restored+=block.text;
    cellNext=block.nextOffset===null?null:{from:0,offset:block.nextOffset};
  }
  assert.equal(restored,long);
});

test('table cells expose remaining blocks and nested table targets instead of silently truncating', async () => {
  const {ctx,scope}=await context(),roots=[],f=queryTree(ctx,roots),inner=f.table([[f.content([f.para('nested')])]]);
  roots.push(f.table([[f.content([...Array.from({length:25},(_,i)=>f.para(String(i))),inner])]]));
  const target=JSON.parse(JSON.stringify(ctx.window.agentNativeQuery().data.blocks[0].target));
  scope.agentRequest.request={type:'table',target};const cell=ctx.window.agentNativeQuery().data.cells[0];
  assert.deepEqual(JSON.parse(JSON.stringify(cell.next)),{from:20,offset:0});
  scope.agentRequest.request={type:'read',target:JSON.parse(JSON.stringify(cell.target)),...JSON.parse(JSON.stringify(cell.next))};
  const blocks=ctx.window.agentNativeQuery().data.blocks;assert.equal(blocks.length,6);assert.equal(blocks.at(-1).kind,'table');
  scope.agentRequest.request={type:'table',target:JSON.parse(JSON.stringify(blocks.at(-1).target))};
  assert.equal(ctx.window.agentNativeQuery().data.cells[0].blocks[0].text,'nested');
});

test('oversized cell hyperlink metadata is marked incomplete and remains available by block target', async () => {
  const {ctx,scope}=await context(),roots=[],f=queryTree(ctx,roots),text='link'.repeat(3000),url='https://example.test/'+ 'a'.repeat(18000);
  const link={GetClassType:()=> 'hyperlink',GetElementsCount:()=>1,GetElement:()=>({GetClassType:()=> 'run',GetText:()=>text}),GetLinkedText:()=>url,GetScreenTipText:()=>''};
  const paragraph=f.para(text);paragraph.GetElementsCount=()=>1;paragraph.GetElement=()=>link;
  paragraph.ToJSON=()=>JSON.stringify({type:'paragraph',content:[{type:'hyperlink'}]});
  roots.push(f.table([[f.content([paragraph])]]));
  const target=JSON.parse(JSON.stringify(ctx.window.agentNativeQuery().data.blocks[0].target));
  scope.agentRequest.request={type:'table',target};const result=ctx.window.agentNativeQuery();
  assert.equal(result.execution,'applied');const cell=result.data.cells[0];assert.ok(Buffer.byteLength(JSON.stringify(cell))<=8192);
  assert.equal(cell.blocks[0].linksComplete,false);assert.equal(cell.blocks[0].links.length,0);
  scope.agentRequest.request={type:'read',target:JSON.parse(JSON.stringify(cell.target)),limit:1};
  assert.equal(ctx.window.agentNativeQuery().data.blocks[0].links[0].url,url);
});
