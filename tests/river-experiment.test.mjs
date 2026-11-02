import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const box={module:{exports:{}},performance};
vm.runInNewContext(fs.readFileSync('tests/fixtures/optical/legacy/river-spaces.js','utf8'),box);
const api=box.module.exports,Q=16384;
function rows(){return Array.from({length:5},(_,line)=>({line,page:0,x:25,y:30+line*5,em:4.2,last:line===4,items:[
 {text:'primeira',q:20*Q,natural:20,space:false},
 {text:' ',q:Math.round(1.5*Q),natural:1,space:true,mutable:line!==4},
 {text:'intermediária',q:25*Q,natural:25,space:false},
 {text:' ',q:Math.round(1.5*Q),natural:1,space:true,mutable:line!==4},
 {text:'última',q:20*Q,natural:20,space:false}
]}));}
test('experimental redistribution preserves integer line sums, natural advances and author text',()=>{
 for(const mode of ['suave','moderada','forte']){
  const r=rows(),before=JSON.stringify(r),result=api.optimize(r,mode);
  assert.ok(result.after.score<=result.before.score);assert.ok(result.accepted,'synthetic vertical corridor should allow a small improvement');
  for(const row of r){assert.equal(row.items.reduce((s,t)=>s+(t.delta||0),0),0);
   let shift=0;for(const t of row.items){assert.ok(Number.isInteger(t.delta||0));shift+=t.delta||0;assert.ok(Math.abs(shift)<=api.profiles[mode].shift*row.em*Q+1);
    if(t.space){assert.ok(t.q+(t.delta||0)>=Math.ceil(t.natural*Q-1e-7));assert.ok(Math.abs(t.delta||0)<=Math.floor(api.profiles[mode].fraction*t.natural*Q));}
   }
  }
  assert.equal(JSON.stringify(r.map(x=>({...x,items:x.items.map(t=>{const z={...t};delete z.delta;return z;})}))),before);
  assert.ok(r.at(-1).items.every(t=>!t.delta),'last line must stay unchanged');
 }
});
test('one adjustable space and no river both keep the native result',()=>{
 const r=rows().map(x=>({...x,items:x.items.slice(0,3)}));
 const a=api.optimize(r,'forte');assert.equal(a.changed,0);assert.equal(a.accepted,false);
 const b=rows().slice(0,2);assert.equal(api.optimize(b,'forte').changed,0);
});
test('pages are separate visual neighbourhoods and the detector rejects a deliberate broken corridor',()=>{
 const r=rows().slice(0,3),good=api.analyze(r);assert.ok(good.score>0);
 r[2].page=1;assert.equal(api.analyze(r).score,0);r[2].page=0;r[2].x+=10;assert.ok(api.analyze(r).score<good.score);
});
test('same inputs produce identical adjustments regardless of invocation history',()=>{
 const a=rows(),b=rows();api.optimize(a,'moderada');api.optimize(rows(),'forte');api.optimize(b,'moderada');assert.equal(JSON.stringify(a),JSON.stringify(b));
});

function referenceRows(seed){let state=seed>>>0;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};const rowCount=3+seed%12,spaceCount=2+seed%7;return Array.from({length:rowCount},(_,line)=>{const em=4.2,last=line===rowCount-1,items=[];for(let word=0;word<=spaceCount;word++){const chars=3+Math.floor(random()*8);for(let j=0;j<chars;j++)items.push({text:'a',q:Math.round((.42+random()*.04)*16384),natural:.44,space:false});if(word<spaceCount){const natural=.8+(seed%3)*.1;items.push({text:' ',q:Math.round((natural+(last?0:.35))*16384),natural,space:true,mutable:!last});}}return{line,page:Math.floor(line/(5+seed%6)),x:25+(seed%4)*.2,y:30+(line%(5+seed%6))*5,em,last,items};});}
test('moderate optimization preserves the frozen reference decisions across 64 geometries',()=>{
 const cases=JSON.parse(fs.readFileSync('tests/fixtures/river/moderate-reference.json','utf8'));
 for(const reference of cases){const input=referenceRows(reference.seed),v=api.optimize(input,'moderada'),deltas=[];input.forEach((row,ri)=>row.items.forEach((t,ti)=>{if(t.delta)deltas.push([ri,ti,t.delta]);}));
  assert.equal(v.accepted,reference.accepted,'acceptance seed '+reference.seed);assert.deepEqual(deltas,reference.deltas,'integer deltas seed '+reference.seed);assert.ok(Math.abs(v.after.score-reference.score)<1e-10,'score seed '+reference.seed);assert.ok(Math.abs((v.penalty||0)-reference.penalty)<1e-10,'penalty seed '+reference.seed);
 }
});

function nativeProbeHarness(){
 let checks=0,epoch=1,active=true;
 const item={IsText(){checks++;return true;},IsSpace(){return false;},IsParaEnd(){return false;},GetCodePoint(){return 97;},GetWidth(){return .4;},GetWidthVisible(){return .4;},IsTemporaryHyphenAfter(){return false;}};
 class Run{constructor(){this.Content=Array.from({length:1000},()=>item);}Get_CompiledPr(){return {FontSize:12};}}
 function AlignState(){};AlignState.prototype.handleBidiFlowRunElement=function(data){this.X+=data[1].GetWidthVisible();return true;};
 function Paragraph(){this.Parent=doc;this.Content=[new Run()];this.Lines=Array.from({length:4},(_,i)=>({Y:20+i*5,Ranges:[{XVisible:25}]}));this.Pages=[{Y:0}];}
 Paragraph.AlignRecalcState=AlignState;Paragraph.prototype.GetLogicDocument=function(){return doc;};Paragraph.prototype.GetAbsolutePage=()=>0;
 Paragraph.prototype.private_RecalculateLineAlign=function(line,page,wrap){const a=new AlignState();Object.assign(a,{X:25,LastW:0,SpacesSkip:0,SpacesCounter:0,Paragraph:this});a.handleBidiFlowRunElement([null,item,this.Content[0]],0);return true;};
 const doc={GetRecalcId:()=>epoch};const box={module:{exports:{}},performance,AscWord:{Paragraph,ParaRun:Run,ParagraphComposer:{active:()=>active}}};vm.runInNewContext(fs.readFileSync('tests/fixtures/optical/legacy/river-spaces.js','utf8'),box);const probe=box.AscWord.RiverExperiment,p=new Paragraph(),pr={Jc:3,Bidi:false},wrap={End:false};probe.configure(doc,'control');
 return {probe,p,pr,wrap,checks:()=>checks,nextEpoch:()=>epoch++,deactivate:()=>{active=false;},disable:()=>probe.configure(doc,'off'),enable:()=>probe.configure(doc,'control'),line(i){wrap.End=i===3;return p.private_RecalculateLineAlign(i,0,wrap,pr,false);}};
}
test('native eligibility examines the paragraph once in one alignment pass',()=>{
 const h=nativeProbeHarness();for(let i=0;i<4;i++)h.line(i);assert.equal(h.probe.snapshot(h.p).rows.length,4);assert.equal(h.checks(),1000,'unchanged text must not be rescanned on every line');
});
test('a different native recalculation cannot reuse a partial eligibility record',()=>{
 const h=nativeProbeHarness();h.line(0);h.nextEpoch();h.line(1);assert.equal(h.probe.snapshot(h.p),null);
});
test('a native page transition may copy paragraph properties within the same pass',()=>{
 const h=nativeProbeHarness();h.line(0);for(let i=1;i<4;i++){h.pr={Jc:3,Bidi:false};h.wrap.End=i===3;h.p.private_RecalculateLineAlign(i,0,h.wrap,h.pr,false);}assert.equal(h.probe.snapshot(h.p)?.rows.length,4);assert.equal(h.checks(),1000);
});
test('native multi-range fallback discards the entire experimental paragraph record',()=>{
 const h=nativeProbeHarness();h.p.Lines[1].Ranges.push({XVisible:60});for(let i=0;i<4;i++)h.line(i);assert.equal(h.probe.snapshot(h.p),null,'an unsupported range must not leave a sparse replay');
});
test('non-sequential native lines cannot create a sparse experimental replay',()=>{
 const h=nativeProbeHarness();h.line(0);h.line(2);h.line(3);assert.equal(h.probe.snapshot(h.p),null);
});
test('ordered corridor scoring preserves an inclusive diagonal boundary and rejects touching intervals',()=>{
 for(const direction of [-1,1]){const diagonal=rows().slice(0,3);diagonal.forEach((r,i)=>{r.x+=direction*i*1.75;});assert.equal(api.analyze(diagonal).score,4.5);
  diagonal[1].x+=direction/16384;assert.equal(api.analyze(diagonal).score,0);}
 const touching=rows().slice(0,3);touching[2].x+=1.5;assert.equal(api.analyze(touching).score,0);
});
test('ordered corridor scoring avoids quadratic scans of clearly distant middle-line spaces',()=>{
 const r=Array.from({length:3},(_,i)=>({page:0,x:25,y:30+i*5,items:Array.from({length:60},()=>[{text:'a',q:Q,natural:1},{text:' ',q:Q,natural:1,space:true}]).flat()}));const g=r.map(api.bounds);let reads=0;
 for(const s of g[1]){const value=s.center;Object.defineProperty(s,'center',{get(){reads++;return value;}});}
 assert.equal(api.riverNeighborhood(r,0,g),60);assert.ok(reads<480,'the admissible diagonal band should not visit all 3600 pairs; reads='+reads);
});

function sparseReplayHarness(mutateNatural=false){
 let styleReads=0;const aligned=[],doc={GetRecalcId:()=>1};
 class Run{constructor(size){this.size=size;this.Content=[];}Get_CompiledPr(){styleReads++;return {FontSize:this.size};}}
 const normal=new Run(12),large=new Run(18),lines=[];
 for(let line=0;line<5;line++){
  const items=[];
  for(let i=0;i<5;i++){const space=i===1||i===3,run=line===2&&i===4?large:normal;
   const item={run,width:space?1:10,baseVisible:(space?1.5:10)*Q,WidthVisible:0,IsText:()=>!space,IsSpace:()=>space,IsParaEnd:()=>false,GetCodePoint:()=>space?32:97,GetWidth(){return this.width;},GetWidthVisible(){return this.WidthVisible/Q;}};
   items.push(item);run.Content.push(item);
  }
  lines.push(items);
 }
 function AlignState(){};
 AlignState.prototype.handleBidiFlowRunElement=function(data){this.X+=data[1].GetWidthVisible();if(data[1].IsSpace())this.SpacesCounter--;return true;};
 function Paragraph(){this.Parent=doc;this.Content=[normal,large];this.Pages=[{Y:0}];this.Lines=lines.map((_,i)=>({Y:20+i*5,Ranges:[{XVisible:25}]}));}
 Paragraph.AlignRecalcState=AlignState;Paragraph.prototype.GetLogicDocument=()=>doc;Paragraph.prototype.GetAbsolutePage=()=>0;
 Paragraph.prototype.private_RecalculateLineAlign=function(line){aligned.push(line);const state=new AlignState();Object.assign(state,{X:25,LastW:0,SpacesSkip:0,SpacesCounter:2,Paragraph:this});for(const item of lines[line]){item.WidthVisible=item.baseVisible;state.handleBidiFlowRunElement([null,item,item.run],0);}return true;};
 const cx={module:{exports:{}},performance,AscWord:{Paragraph,ParaRun:Run,ParagraphComposer:{active:()=>true},OpticalSpaceExperiment:{measure:()=>null,optimize(rows){rows[0].items[1].delta=819;rows[0].items[3].delta=-819;if(mutateNatural)lines[0][0].width+=.01;return {accepted:true};}}}};
 vm.runInNewContext(fs.readFileSync('tests/fixtures/optical/legacy/river-spaces.js','utf8'),cx);
 const p=new Paragraph(),probe=cx.AscWord.RiverExperiment,wrap={End:false,Line:4,Range:0};probe.configure(doc,'combinada');
 return {aligned,styleReads:()=>styleReads,probe,p,line(i){wrap.End=i===4;return p.private_RecalculateLineAlign(i,0,wrap,{Jc:3,Bidi:false},false);}};
}
test('native replay changes only adjusted lines and preserves final native state and mixed font em',()=>{
 const h=sparseReplayHarness();for(let i=0;i<5;i++)h.line(i);
 assert.deepEqual(h.aligned,[0,1,2,3,4,0,4]);
 const snapshot=h.probe.snapshot(h.p);assert.equal(snapshot.rows[2].em,18*25.4/72);
 assert.equal(snapshot.rows[0].items[1].deltaQ,819);assert.equal(snapshot.rows[0].items[3].deltaQ,-819);
 assert.equal(h.styleReads(),6,'compiled run font is stable during each synchronous line pass');
});
test('native geometry guard rejects a refiner that corrupts natural width before replay',()=>{
 const h=sparseReplayHarness(true);for(let i=0;i<4;i++)h.line(i);
 assert.throws(()=>h.line(4),/native-geometry invariant/);
});

test('disabled refinement releases the previous paragraph capture on the native pass',()=>{
 const h=nativeProbeHarness();for(let i=0;i<4;i++)h.line(i);
 assert.ok(h.probe.snapshot(h.p),'enabled pass captured native geometry');
 h.disable();for(let i=0;i<4;i++)h.line(i);
 assert.equal(h.probe.snapshot(h.p),null,'disabled alignment must not retain stale element references and diagnostics');
 h.enable();for(let i=0;i<4;i++)h.line(i);
 assert.equal(h.probe.snapshot(h.p).rows.length,4,'reenabling reconstructs the capture from current native alignment');
});
