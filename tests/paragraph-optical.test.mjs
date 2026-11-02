import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {gunzipSync} from 'node:zlib';
import {opticalReferenceRows} from './fixtures/optical/reference-input.mjs';

function load(fonts={}){
 const path='extensions/paragraph-composer/optical.js';
 assert.ok(fs.existsSync(path),'the maintained optical module must exist');
 const cx={module:{exports:{}},performance,AscWord:{},Asc:{linerule_Auto:1,linerule_Exact:2},
  AscFonts:{NO_GRAPHEME:-1,MEASURE_FONTSIZE:576,GetGraphemeBBox:id=>fonts[id]},
  AscCommon:{CTextMeasurer:class{Init(){}}}};
 cx.window=cx;vm.runInNewContext(fs.readFileSync(path,'utf8'),cx);
 return {cx,api:cx.AscWord.ParagraphOptical};
}
function frozen(){
 const f=JSON.parse(gunzipSync(fs.readFileSync('tests/fixtures/optical/native-break-model.json.gz'))),fonts={},run={getTextMetrics:()=>f.metrics};
 const units=f.units.map(([natural,space,left,right,flags,cp],i)=>{
  const scale=((flags>>>16)&65535)/64/576*25.4/72;
  if(left!==null)fonts[i+1]={minX:left/scale,maxX:right/scale};
  return {run,space,item:{Flags:flags,GetWidth:()=>natural,GetCodePoint:()=>cp,GetGrapheme:()=>left===null?-1:i+1}};
 });
 const {api,cx}=load(fonts),edges=new Map(f.edges.map(e=>[e[0]+':'+e[1],e]));
 vm.runInNewContext(fs.readFileSync('extensions/paragraph-composer/engine.js','utf8'),cx);
 const input={points:f.points,width:f.width,firstWidth:f.firstWidth,justify:f.justify,hyphenLimit:f.hyphenLimit,
  originX:f.pageX+(f.pr.Ind.Left||0),availableHeight:1000,
  measure:(a,b)=>{const e=edges.get(a+':'+b);return e?{width:e[2],spaceWidth:e[3],naturalWidth:e[4]===null?undefined:e[4]}:null;}};
 const model={units,references:[],hyphens:new Map(f.hyphens),prefixAdjust:new Map(f.prefixAdjust),suffixAdjust:new Map(f.suffixAdjust),opticalLeft:f.opticalLeft,opticalRight:f.opticalRight,wordStart:f.wordStart};
 const pr={...f.pr,ParagraphComposer:true},doc={},p={Pages:[{X:999}],GetLogicDocument:()=>doc,Get_CompiledPr2:()=>({ParaPr:pr})};
 return {f,input,model,pr,p,api,solve:cx.AscWord.ParagraphComposer.solve};
}
test('one maintained optical API has no independent document modes or persistent settings',()=>{
 const {api,cx}=load();assert.equal(typeof api.select,'function');assert.equal(typeof api.refine,'function');
 assert.equal(api.configure,undefined);assert.equal(api.setSessionDefault,undefined);assert.equal(api.profiles,undefined);
 assert.equal(cx.AscWord.RiverExperiment,undefined);assert.equal(cx.AscWord.OpticalBreakExperiment,undefined);
});
test('integrated combined quality preserves all 64 frozen decisions and scores',()=>{
 const {api}=load();
 for(const reference of JSON.parse(fs.readFileSync('tests/fixtures/optical/combined-reference.json','utf8'))){
  const rows=opticalReferenceRows(reference.seed),r=api.refine(rows),deltas=[];
  rows.forEach((row,ri)=>row.items.forEach((t,ti)=>{if(t.delta)deltas.push([ri,ti,t.delta]);}));
  assert.equal(r.accepted,reference.accepted);assert.deepEqual(deltas,reference.deltas);assert.equal(r.after.score,reference.score);
  assert.deepEqual(JSON.parse(JSON.stringify(r.opticalAfter||null)),reference.optical);
 }
});
test('integrated optical quality really chooses a different guarded native composition',()=>{
 const {api,input,model,p,solve,f}=frozen(),baseline=solve(input),chosen=api.select(input,model,p,baseline,solve),record=api.snapshot(p);
 assert.notEqual(JSON.stringify(chosen.lines),JSON.stringify(baseline.lines));
 assert.deepEqual(Array.from(chosen.lines,l=>l.to),f.selected.lines.map(l=>l.to));
 assert.ok(record.projectedAfter.score<record.projectedBefore.score*.98);
 assert.ok(record.alternatives<=4);assert.equal(chosen.lines.length,baseline.lines.length);
 assert.ok(chosen.cost<=baseline.cost+Math.min(.5,.05*Math.max(1,baseline.cost))+1e-9);
});
test('composition off bypasses optical selection even when independent margins are on',()=>{
 const {api,input,model,p,pr,solve}=frozen(),baseline=solve(input);pr.ParagraphComposer=false;pr.OpticalMarginAlignment=true;
 assert.strictEqual(api.select(input,model,p,baseline,()=>{throw Error('unexpected solver');}),baseline);
 assert.equal(api.snapshot(p),null);
});
test('optical selection uses current wrap origin and never stale paragraph Pages geometry',()=>{
 const {api,input,model,p,solve}=frozen(),baseline=solve(input),first=api.select(input,model,p,baseline,solve),record=JSON.stringify(api.snapshot(p));
 p.Pages=[{X:-10000}];assert.equal(JSON.stringify(api.select(input,model,p,baseline,solve)),JSON.stringify(first));
 assert.equal(JSON.stringify(api.snapshot(p)),record);
});
test('unknown or crossing-page projection keeps the original native global composition',()=>{
 const {api,input,model,p,solve}=frozen(),baseline=solve(input);input.availableHeight=1;
 assert.strictEqual(api.select(input,model,p,baseline,solve),baseline);assert.equal(api.snapshot(p).reason,'unbounded-page-projection');
 delete input.availableHeight;assert.strictEqual(api.select(input,model,p,baseline,solve),baseline);
});
test('hyperlink and note-reference contexts retain PR6 global plans without unsupported optical replay',()=>{
 for(const kind of ['link','note']){const {api,input,model,p,solve}=frozen(),baseline=solve(input);
  if(kind==='link')model.units[0].runPath=[0,0];else model.references=[{}];
  assert.strictEqual(api.select(input,model,p,baseline,solve),baseline);assert.equal(api.snapshot(p).reason,'unsupported-replay-content');
 }
});

test('native adapter follows the existing composition property and keeps exact integer geometry',()=>{
 const Q=16384,doc={GetRecalcId:()=>1};let reads=0;
 class Run{Get_CompiledPr(){reads++;return {FontSize:12};}}
 const run=new Run(),lines=Array.from({length:4},()=>Array.from({length:5},(_,i)=>{
  const space=i===1||i===3,width=space?1:10;
  return {Flags:768<<16,base:(space?1.5:width)*Q,WidthVisible:0,IsText:()=>!space,IsSpace:()=>space,IsParaEnd:()=>false,
   GetCodePoint:()=>space?32:97+i,GetGrapheme:()=>space?-1:i+1,GetWidth:()=>width,GetWidthVisible(){return this.WidthVisible/Q;}};
 }));run.Content=lines.flat();
 function Align(){};Align.prototype.handleBidiFlowRunElement=function(data){this.X+=data[1].GetWidthVisible();if(data[1].IsSpace())this.SpacesCounter--;};
 function Paragraph(){this.Parent=doc;this.Content=[run];this.Pages=[{Y:0}];this.Lines=lines.map((_,i)=>({Y:20+i*5,Ranges:[{XVisible:25}]}));}
 Paragraph.AlignRecalcState=Align;Paragraph.prototype.GetLogicDocument=()=>doc;Paragraph.prototype.GetAbsolutePage=()=>0;
 Paragraph.prototype.private_RecalculateLineAlign=function(line){const a=new Align();Object.assign(a,{X:25,LastW:0,Paragraph:this,SpacesSkip:0,SpacesCounter:2});for(const t of lines[line]){t.WidthVisible=t.base;a.handleBidiFlowRunElement([null,t,run],0);}return true;};
 const scale=12/576*25.4/72,cx={performance,Asc:{},AscWord:{Paragraph,ParaRun:Run,ParagraphComposer:{active:()=>true,hasPlan:()=>true}},
  AscFonts:{NO_GRAPHEME:-1,GetGraphemeBBox:id=>({minX:(id===3?.1:0)/scale,maxX:(id===1?9.8:10)/scale})},AscCommon:{CTextMeasurer:class{Init(){}}}};cx.window=cx;
 vm.runInNewContext(fs.readFileSync('extensions/paragraph-composer/optical.js','utf8'),cx);
 const p=new Paragraph(),pr={ParagraphComposer:true,Jc:3,Bidi:false},wrap={Line:3,Range:0};
 function pass(){for(let i=0;i<4;i++){wrap.End=i===3;p.private_RecalculateLineAlign(i,0,wrap,pr,false);}}
 pass();const before=cx.AscWord.ParagraphOptical.alignmentSnapshot(p);assert.ok(before.result.accepted);
 for(const row of before.rows)assert.equal(row.sumQ,row.baselineSumQ);
 assert.equal(cx.AscWord.ParagraphOptical.stats().failures.length,0);
 const previousReads=reads;pr.ParagraphComposer=false;pr.OpticalMarginAlignment=true;pass();
 assert.equal(reads,previousReads,'disabled refinement must not read glyph/run metrics');assert.equal(cx.AscWord.ParagraphOptical.alignmentSnapshot(p),null);
 for(const row of lines)for(const t of row)assert.equal(t.WidthVisible,t.base);
 pr.ParagraphComposer=true;cx.AscWord.ParagraphComposer.hasPlan=()=>false;pass();
 assert.equal(cx.AscWord.ParagraphOptical.alignmentSnapshot(p),null,'an enabled property cannot refine text which the native global planner rejected');
});
