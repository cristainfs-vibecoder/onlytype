import test from 'node:test';
import assert from 'node:assert/strict';
const { nativeOffsets, textSlices } = await import('../shared/agent-range.mjs').catch(()=>({}));

test('text offsets account for native run boundaries without counting them as characters',()=>{
  assert.equal(typeof nativeOffsets,'function');
  const paragraph={type:'paragraph',content:[{type:'run',content:['Texto ']},{type:'run',content:['sob'],reviewType:'add'},{type:'run',content:['para revisão.']},{type:'endRun',content:[]}]};
  assert.deepEqual(nativeOffsets(paragraph,9,13),{start:11,end:15});
  assert.deepEqual(nativeOffsets(paragraph,6,9),{start:7,end:10});
  assert.deepEqual(nativeOffsets(paragraph,6,6),{start:7,end:7});
});

test('Unicode offsets and empty native runs keep the requested textual range',()=>{
  assert.equal(typeof nativeOffsets,'function');
  const paragraph={type:'paragraph',content:[{type:'run',content:[]},{type:'run',content:['A🌳']},{type:'run',content:['B']},{type:'endRun',content:[]}]};
  assert.deepEqual(nativeOffsets(paragraph,1,3),{start:2,end:3});
  assert.deepEqual(nativeOffsets(paragraph,3,4),{start:4,end:5});
  assert.throws(()=>nativeOffsets(paragraph,2,3));
});

const noted=[{run:true,content:['Antes.',{type:'endnoteRef',number:11}]},
  {run:true,content:[' Frase entre notas.']},{run:true,content:[{type:'endnoteRef',number:12},' Depois.']}];

test('text slices locate an edit inside a run between endnote references',()=>{
  assert.equal(typeof textSlices,'function');
  assert.deepEqual(textSlices(noted,7,12),{text:'Antes. Frase entre notas. Depois.',slices:[{element:1,from:1,to:6}]});
  assert.deepEqual(textSlices([{run:true,content:[{type:'endnoteRef',number:11},'Frase',{type:'endnoteRef',number:12}]}],1,3),
    {text:'Frase',slices:[{element:0,from:2,to:4}]});
});

test('text slices delete a whole sentence run between two notes without taking either note',()=>{
  assert.deepEqual(textSlices(noted,6,25).slices,[{element:1,from:0,to:19}]);
});

test('text slices allow an interval ending immediately before a note',()=>{
  assert.deepEqual(textSlices(noted,0,6).slices,[{element:0,from:0,to:6}]);
});

test('text slices refuse an interval crossing a note and identify its position',()=>{
  assert.throws(()=>textSlices(noted,0,7),error=>error.code==='PROTECTED_CONTENT'&&/nota de fim nº 11/.test(error.message)&&/posição 6/.test(error.message));
  assert.throws(()=>textSlices([{run:true,content:['A',{type:'footnoteRef',number:2},'B']}],0,2),
    error=>error.code==='PROTECTED_CONTENT'&&/nota de rodapé nº 2/.test(error.message));
});

const instruction='REF _Ref100000009 \\n \\h ';
const field=[{run:true,content:['A ',{type:'fldChar',fldCharType:'begin'},{type:'instrText',instr:instruction}]},
  {run:true,content:[]},{run:true,content:[{type:'fldChar',fldCharType:'separate'},'3',{type:'fldChar',fldCharType:'end'},' fim']},
  {run:true,content:[' seguro']}];

test('text slices protect REF results across runs and name the field instruction',()=>{
  assert.throws(()=>textSlices(field,2,3),error=>error.code==='PROTECTED_CONTENT'&&error.message.includes('o campo '+instruction.trim()));
  assert.deepEqual(textSlices(field,3,7).slices,[{element:2,from:3,to:7}]);
  assert.deepEqual(textSlices(field,7,14).slices,[{element:3,from:0,to:7}]);
});

test('text slices protect unknown native positions after instruction text until the next run',()=>{
  const elements=[{run:true,content:[{type:'fldChar',fldCharType:'begin'},{type:'instrText',instr:instruction},
    {type:'fldChar',fldCharType:'separate'},'3',{type:'fldChar',fldCharType:'end'},' fim']},{run:true,content:[' seguro']}];
  assert.throws(()=>textSlices(elements,1,5),error=>error.code==='PROTECTED_CONTENT'&&error.message.includes(instruction.trim()));
  assert.deepEqual(textSlices(elements,5,12).slices,[{element:1,from:0,to:7}]);
});

test('text insertion at a note boundary chooses the following run',()=>{
  assert.deepEqual(textSlices(noted,6,6).slices,[{element:1,from:0,to:0}]);
  assert.deepEqual(textSlices(noted,25,25).slices,[{element:2,from:1,to:1}]);
});

test('bookmark and comment marks with empty text are transparent between run slices',()=>{
  const elements=[{run:true,content:['A']},{run:false,text:'',label:'um objeto do parágrafo'},{run:true,content:['B']}];
  assert.deepEqual(textSlices(elements,0,2),{text:'AB',slices:[{element:0,from:0,to:1},{element:2,from:0,to:1}]});
});

test('non-run text is guarded but does not block insertion in the adjacent run',()=>{
  const elements=[{run:true,content:['A']},{run:false,text:'link',label:'um hiperlink'},{run:true,content:['B']}];
  assert.throws(()=>textSlices(elements,1,2),error=>error.code==='PROTECTED_CONTENT'&&/um hiperlink/.test(error.message));
  assert.deepEqual(textSlices(elements,1,1).slices,[{element:0,from:1,to:1}]);
  assert.deepEqual(textSlices(elements,5,5).slices,[{element:2,from:0,to:0}]);
  assert.throws(()=>textSlices(elements,2,2),{code:'PROTECTED_CONTENT'});
});

test('text slices count code points natively and reject split surrogates and invalid offsets',()=>{
  const elements=[{run:true,content:['A🌳B']}];
  assert.deepEqual(textSlices(elements,1,3).slices,[{element:0,from:1,to:2}]);
  for(const [start,end]of [[2,3],[1,2],[-1,0],[0,5],[3,1],[0.5,1]])assert.throws(()=>textSlices(elements,start,end),{code:'INVALID_RANGE'});
});

test('text slices allow an empty paragraph only when it has a run',()=>{
  assert.deepEqual(textSlices([{run:false,text:''},{run:true,content:[]}],0,0),{text:'',slices:[{element:1,from:0,to:0}]});
  assert.throws(()=>textSlices([{run:false,text:''}],0,0),{code:'PROTECTED_CONTENT'});
});

test('tabs and wrapping breaks are text while page breaks and unknown objects are barriers',()=>{
  const elements=[{run:true,content:['A',{type:'tab'},'B',{type:'break',breakType:'textWrapping'},'C',
    {type:'break',breakType:'page'},'D',{type:'drawing'},'E']}];
  assert.deepEqual(textSlices(elements,0,5),{text:'A\tB\nCDE',slices:[{element:0,from:0,to:5}]});
  assert.throws(()=>textSlices(elements,4,6),{code:'PROTECTED_CONTENT'});
  assert.throws(()=>textSlices(elements,5,7),{code:'PROTECTED_CONTENT'});
});

test('text slices guard a run whose native item count differs from its JSON',()=>{
  const elements=[{run:true,content:['A🌳',{type:'tab'},'B'],itemCount:5},{run:true,content:[' seguro'],itemCount:7}];
  for(const [start,end]of [[0,1],[1,3],[3,5],[0,0]])assert.throws(()=>textSlices(elements,start,end),
    error=>error.code==='PROTECTED_CONTENT'&&/um campo iniciado em outro parágrafo/.test(error.message));
  assert.deepEqual(textSlices(elements,5,12).slices,[{element:1,from:0,to:7}]);
  elements[0].itemCount=4;
  assert.deepEqual(textSlices(elements,0,5).slices,[{element:0,from:0,to:4}]);
});

test('synthetic instruction text may differ from the native item count of a begin run',()=>{
  const elements=[{run:true,content:['A ',{type:'fldChar',fldCharType:'begin'},{type:'instrText',instr:instruction}],itemCount:3}];
  assert.deepEqual(textSlices(elements,0,2).slices,[{element:0,from:0,to:2}]);
});

test('large paragraph mapping allocates spans per serialized item rather than per code point',()=>{
  const value='A🌳'.repeat(100000),original=Array.prototype.push;
  let objects=0;
  Array.prototype.push=function(...items){objects+=items.filter(item=>item&&typeof item==='object'&&'start' in item&&'end' in item).length;return original.apply(this,items);};
  let slices,offsets;
  try {
    slices=textSlices([{run:true,content:[value]}],150000,150001);
    offsets=nativeOffsets({content:[{type:'run',content:[value]}]},150000,150001);
  } finally {Array.prototype.push=original;}
  assert.deepEqual(slices.slices,[{element:0,from:100000,to:100001}]);
  assert.deepEqual(offsets,{start:100000,end:100001});
  assert.ok(objects<=4,`Expected at most four span objects, allocated ${objects}`);
});
