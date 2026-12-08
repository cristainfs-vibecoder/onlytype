import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Paragraph_Recalculate.js',
  'validation/sources/sdkjs/word/Editor/Paragraph.js',
  'validation/sources/sdkjs/word/Editor/Document.js');
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const context={AscWord:{},AscCommon:{c_oVariantTypes:{vtLpwstr:31},align_Left:0,align_Justify:3},WeakMap,Map,Set,Float64Array,Uint32Array,Uint8Array,Number,Math,JSON,Object,Array,Infinity};context.window=context;
try {vm.runInNewContext(await readFile(new URL('../extensions/paragraph-composer/engine.js',import.meta.url),'utf8'),context);}catch(e){if(e.code!=='ENOENT')throw e;}
const api=context.AscWord.ParagraphComposer || {};
vm.runInNewContext(await readFile(new URL('../extensions/paragraph-composer/last-line.js',import.meta.url),'utf8'),context);
function model(widths,capacity,justify=true){
 const prefix=[0];for(const w of widths)prefix.push(prefix.at(-1)+w+1);
 return {points:widths.map((_,i)=>({offset:i,hyphen:false})).concat({offset:widths.length,hyphen:false}),width:capacity,firstWidth:capacity,justify,hyphenLimit:0,
 measure:(a,b)=>({width:prefix[b]-prefix[a]-1,spaces:b-a-1,spaceWidth:b-a-1})};
}
test('paragraph-wide planner chooses balanced legal lines rather than a greedy first line',()=>{
 assert.equal(typeof api.solve,'function','paragraph composer has not been implemented');
 const m=model([2,2,2,2,2,3,7],13),r=api.solve(m);
 assert.deepEqual(Array.from(r.lines,x=>[x.from,x.to]),[[0,3],[3,6],[6,7]]);
 assert.equal(m.points.length,8);
});
test('one word never becomes an empty or duplicated line; exact width remains legal',()=>{
 assert.equal(typeof api.solve,'function');
 assert.deepEqual(Array.from(api.solve(model([11],11)).lines,x=>[x.from,x.to]),[[0,1]]);
 assert.equal(api.solve(model([12],11)),null);
});
test('first-line measure and deterministic ties do not consume extra text',()=>{
 assert.equal(typeof api.solve,'function');
 const m=model([3,3,3,3,3],11);m.firstWidth=7;
 const a=api.solve(m),b=api.solve(m);
 assert.equal(JSON.stringify(a),JSON.stringify(b));assert.equal(a.lines[0].to,2);assert.equal(a.lines.at(-1).to,5);
 for(let i=1;i<a.lines.length;i++)assert.equal(a.lines[i].from,a.lines[i-1].to);
});
test('selected hyphen breaks obey the native consecutive limit',()=>{
 assert.equal(typeof api.solve,'function');
 const m={points:[{offset:0},{offset:1,hyphen:true},{offset:2,hyphen:true},{offset:3}],width:4,firstWidth:4,justify:true,hyphenLimit:1,measure:(a,b)=>({width:(b-a)*3,spaces:0,spaceWidth:0})};
 assert.equal(api.solve(m),null);m.hyphenLimit=0;assert.equal(api.solve(m).lines.length,3);
});
test('versioned property decoding preserves invalid and future metadata for callers',()=>{
 assert.equal(typeof api.decode,'function');
 assert.deepEqual(JSON.parse(JSON.stringify(api.decode(null))),{version:0,styles:[],unsupported:false});
 assert.equal(api.decode('{"version":1,"enabled":true}').enabled,true);
 for(const raw of ['invalid','{"version":2,"enabled":true}','{"version":1,"enabled":"yes"}']){
  const r=api.decode(raw);assert.equal(r.unsupported,true);
 }
});
test('document-level activation APIs are absent after moving configuration into styles',()=>{
 assert.equal(api.setEnabled,undefined);assert.equal(api.applySettings,undefined);assert.equal(api.settings,undefined);
 const config=api.configuration({ParagraphComposer:true,OpticalMarginAlignment:false});
 assert.equal(config.composer.enabled,true);assert.equal(config.optical.enabled,false);
});

test('percentage profiles preserve old defaults and reject out-of-range metadata',()=>{
 const read = (field, value) => api.decode(JSON.stringify({version:2,styles:[{id:'Normal',value}]}),true,field);
 assert.equal(api.configuration({OpticalMarginAlignment:true}).optical.enabled,true);
 assert.equal(api.configuration({OpticalMarginAlignment:true,OpticalIntensity:3}).optical.enabled,false);
 assert.equal(api.configuration({OpticalMarginAlignment:true,OpticalIntensity:40800}).optical.enabled,false);
 assert.equal(api.configuration({ParagraphComposer:true}).redistribution,10);
 assert.equal(api.configuration({ParagraphComposer:true,SpaceRedistribution:0}).redistribution,0);
 assert.equal(api.configuration({ParagraphComposer:true,SpaceRedistribution:16}).redistribution,0);
 assert.equal(read('OpticalIntensity',40803).unsupported,false);
 assert.equal(read('OpticalIntensity',40804).unsupported,true);
 assert.equal(read('SpaceRedistribution',21).unsupported,false);
 assert.equal(read('SpaceRedistribution',22).unsupported,true);
});

test('the native adapter rejects non-body, numbered, bidi and variable-width contexts',()=>{
 assert.equal(typeof api.eligible,'function');
 const doc={CustomProperties:{getAllProperties:()=>[{asc_getName:()=> 'ParagraphComposer',asc_getValue:()=> '{"version":1,"enabled":true}'}]},GetDocumentSettings:()=>({}),DrawingObjects:{drawingObjects:[]}};
 const section={GetColumnCount:()=>1,GetGutter:()=>0};
 const p={Parent:doc,GetLogicDocument:()=>doc,GetTopDocumentContent:()=>doc,IsTableCellContent:()=>false,Is_Inline:()=>true,Get_SectionPr:()=>undefined,Get_SectPr:()=>section,Content:[]};
 const pr={Jc:0,Bidi:false,ParagraphComposer:true};
 assert.equal(api.eligible(p,pr),true);
 for(const bad of [{Jc:2,Bidi:false},{Jc:0,Bidi:true},{Jc:0,NumPr:{NumId:1}}])assert.equal(api.eligible(p,{ParagraphComposer:true,...bad}),false);
 p.IsTableCellContent=()=>true;assert.equal(api.eligible(p,pr),false);p.IsTableCellContent=()=>false;
 section.GetColumnCount=()=>2;assert.equal(api.eligible(p,pr),false);
});
test('legacy metadata does not become a live global layout switch',()=>{
 assert.equal(typeof api.sync,'function');let raw=null,requests=0;
 const doc={CustomProperties:{getAllProperties:()=>raw===null?[]:[{asc_getName:()=> 'ParagraphComposer',asc_getValue:()=>raw}]},RecalcInfo:{Set_NeedRecalculateFromStart:()=>requests++}};
 assert.equal(api.sync(doc),false);raw='{"version":1,"enabled":true}';assert.equal(api.sync(doc),false);assert.equal(api.sync(doc),false);raw=null;assert.equal(api.sync(doc),false);assert.equal(requests,0);
});

test('whole-paragraph composition bypasses only the incompatible native fast-range path', { skip },async()=>{
 const source=await readFile(new URL('../validation/sources/sdkjs/word/Editor/Paragraph_Recalculate.js',import.meta.url),'utf8');
 const start=source.indexOf('Paragraph.prototype.RecalculateFastRunRange = function(');const end=source.indexOf('\nParagraph.prototype.',start+1);
 const cx={AscWord:{LastLineAdjustment:{needsWholeParagraph:()=>false},ParagraphComposer:{active:()=>true}}};
 const fn=vm.runInNewContext('function Paragraph(){};'+source.slice(start,end)+';Paragraph.prototype.RecalculateFastRunRange',cx);
 assert.equal(fn.call({Get_CompiledPr2:()=>({ParaPr:{}}),get Pages(){throw Error('A local range is not sufficient for a paragraph-wide plan');}},{}),-1);
});


test('native dictionary completion invalidates paragraph plans before new opportunities are used', { skip },async()=>{
 const source=await readFile(new URL('../validation/sources/sdkjs/word/Editor/Paragraph.js',import.meta.url),'utf8');
 const start=source.indexOf('Paragraph.prototype.NeedHyphenateText = function()');const end=source.indexOf('\nParagraph.prototype.',start+1);let invalidated=0;
 let lastLineInvalidated=0;
 const cx={AscWord:{LastLineAdjustment:{invalidate:()=>lastLineInvalidated++},ParagraphComposer:{invalidate:()=>invalidated++}}};
 const fn=vm.runInNewContext('function Paragraph(){};'+source.slice(start,end)+';Paragraph.prototype.NeedHyphenateText',cx);
 fn.call({RecalcInfo:{NeedHyphenateText(){}}});assert.equal(invalidated,1);assert.equal(lastLineInvalidated,1);
});

test('native planner agrees with exhaustive partitions on independently scored small paragraphs',()=>{
 let seed=314159;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed;};
 for(let trial=0;trial<80;trial++){
  const words=Array.from({length:7},()=>2+random()%6),capacity=13,m=model(words,capacity);let optimum=Infinity;
  for(let mask=0;mask<64;mask++){
   const ends=[];for(let i=0;i<6;i++)if(mask&(1<<i))ends.push(i+1);ends.push(7);
   let a=0,cost=ends.length,previous=null,valid=true;
   for(let index=0;index<ends.length;index++){
    const b=ends[index],natural=words.slice(a,b).reduce((s,w)=>s+w,0)+b-a-1;
    if(natural>capacity){valid=false;break;}
    if(index<ends.length-1){const gaps=b-a-1,ratio=gaps?(capacity-natural)/gaps:10*(capacity-natural)/capacity;cost+=ratio*ratio;if(previous!==null)cost+=.25*(ratio-previous)**2;previous=ratio;}
    a=b;
   }
   if(valid)optimum=Math.min(optimum,cost);
  }
  const solved=api.solve(m);assert.ok(solved);assert.ok(Math.abs(solved.cost-optimum)<1e-9,JSON.stringify({words,capacity,got:solved.cost,optimum}));
 }
});

test('an existing null-valued metadata property is incompatible, not absent',()=>{
 const property={asc_getName:()=> 'ParagraphComposer',asc_getValue:()=>null};let writes=0;
 const doc={CustomProperties:{getAllProperties:()=>[property]},AddCustomProperty(){writes++;},Recalculate(){}};
 assert.equal(api.compatible(doc,'ParagraphComposer'),false);assert.equal(writes,0);
});

test('a planned final line is rejected if the native run stopped before the paragraph end',()=>{
 const item={GetWidth:()=>1};const doc={CustomProperties:{getAllProperties:()=>[]}};
 const state={plan:{}};const wrap={End:false,Line:0,Range:0,XEnd:10,XRange:0,LineBreakPos:{Get:()=>4},ComposerLine:{state,line:{from:0,to:10,last:true,width:10,hyphen:false},model:{units:Array.from({length:10},()=>({item,space:false})),references:[],endUnit:{runIndex:0,index:10},hyphens:new Map()}}};
 assert.equal(api.endRange({GetLogicDocument:()=>doc},wrap),false);assert.equal(state.plan,null);
});

function nativeFixture(text,hyphenEvery=0){
 Object.assign(context,{para_Text:1,para_Space:2,para_End:3,AscBidi:{FLAG:{RTL:2}}});
 class Run{constructor(){this.Content=[];}IsMathRun(){return false;}Get_CompiledPr(){return{RFonts:{Hint:0}};}Recalculate_MeasureContent(){}}
 context.AscWord.ParaRun=Run;context.AscWord.CParagraphContentPos=class{constructor(){this.Data=[];}Add(i){this.Data.push(i);}};
 const run=new Run();
 for(let i=0;i<text.length;i++){const c=text[i];run.Content.push({Type:c===' '?2:1,GetCodePoint:()=>c.codePointAt(0),GetWidth:()=>1,getBidiType:()=>0,IsTemporary:()=>false,IsTemporaryHyphenAfter:()=>false,ResetTemporaryGrapheme(){},ResetTemporaryHyphenAfter(){},ResetCondensedWidth(){},IsSpaceAfter:()=>false,IsSpaceBefore:()=>false,CanBeAtEndOfLine:()=>c!=='(',CanBeAtBeginOfLine:()=>c!==')',isHyphenAfter:()=>!!hyphenEvery&&(i+1)%hyphenEvery===0,IsLigatureContinue:()=>false});}
 run.Content.push({Type:3});let shapes=0;
 const doc={CustomProperties:{getAllProperties:()=>[{asc_getName:()=> 'ParagraphComposer',asc_getValue:()=> '{"version":1,"enabled":true}'}]},DrawingObjects:{drawingObjects:[]}};
 const pr={Jc:0,ParagraphComposer:true,Ind:{Left:0,Right:0,FirstLine:0}};
 const p={Parent:doc,GetLogicDocument:()=>doc,GetTopDocumentContent:()=>doc,IsTableCellContent:()=>false,Is_Inline:()=>true,Get_SectionPr:()=>undefined,Get_SectPr:()=>({GetColumnCount:()=>1,GetGutter:()=>0}),Content:[run],ShapeTextInRange(){shapes++;},Get_CompiledPr2:()=>({ParaPr:pr})};
 const wrap={XStart:0,XLimit:40,XEnd:40,X:0,Line:0,Range:0,RangesCount:0,autoHyphenation:!!hyphenEvery,autoHyphenLimit:0,hyphenationZone:0,isAutoHyphenation:()=>!!hyphenEvery,getAutoHyphenWidth:()=>1};
 return{p,pr,wrap,shapes:()=>shapes};
}
test('planning at a shifted continuation preserves native metrics of lines already laid out',()=>{
 const {p,wrap,pr}=nativeFixture('aaa bbb ccc ddd eee fff ggg',4);
 Object.assign(wrap,{XLimit:10,XEnd:10});
 api.beginRange(p,wrap,pr);
 assert.ok(wrap.ComposerLine);
 const [text,,,space]=p.Content[0].Content;
 let hyphen=true,temporary=true;
 Object.assign(text,{
  IsTemporary:()=>temporary,IsTemporaryHyphenAfter:()=>hyphen,
  ResetTemporaryGrapheme(){temporary=false;},
  ResetTemporaryHyphenAfter(){hyphen=false;},
  SaveRecalculateObject:()=>[temporary,hyphen],
  LoadRecalculateObject([shape,hyphenAfter]){temporary=shape;hyphen=hyphenAfter;},
 });
 Object.assign(space,{
  Width:12288,WidthOrigin:16384,
  ResetCondensedWidth(){this.Width=this.WidthOrigin;},
  GetWidth(){return this.Width/16384;},
 });
 Object.assign(wrap,{Line:1,XStart:5,X:5,XLimit:15,XEnd:15});
 api.beginRange(p,wrap,pr);
 assert.ok(wrap.ComposerLine,'the translated page still has a composition plan');
 assert.equal(hyphen,true,'a rendered line retains its temporary hyphen');
 assert.equal(temporary,true,'a rendered line retains its shaped glyph');
 assert.equal(space.Width,12288,'a rendered line retains its native space compression');
});

test('native margin edges use independent percentages with the same shaped glyphs',()=>{
 const f=nativeFixture('“A VA'),originalFonts=context.AscFonts;
 const nativeCommon=context.AscCommon;
 context.AscFonts={NO_GRAPHEME:-1,MEASURE_FONTSIZE:576,GetGraphemeBBox:()=>({minX:0,maxX:120}),
  GetGraphemeCodePoints:cp=>[cp]};
 nativeCommon.CTextMeasurer=class{Init(){}};
 const section=f.p.Get_SectPr();
 f.p.Get_SectPr=()=>({...section,GetPageWidth:()=>100});
 Object.assign(f.wrap,{XStart:10,XLimit:50,XEnd:50,X:10});
 f.pr.OpticalMarginAlignment=true;
 for(const item of f.p.Content[0].Content.filter(item=>item.Type===1)){
  item.Flags=768<<16;
  item.GetGrapheme=item.GetCodePoint;
 }
 const edges=(punctuation,letters,flags=3)=>{
  f.pr.OpticalIntensity=(punctuation+101*letters)*4+flags;
  api.beginRange(f.p,f.wrap,f.pr);
  const line=api.opticalEdges(f.p,0,0);
  return [line.left,line.right];
 };
 try{
  const full=edges(100,100);
  assert.ok(full.every(value=>value>0));
  assert.deepEqual(edges(50,25),[full[0]*.5,full[1]*.25]);
  assert.deepEqual(edges(50,25,2),[0,full[1]*.25]);
  assert.deepEqual(edges(0,0),[0,0]);
  assert.deepEqual(edges(100,100),full);
 }finally{
  context.AscFonts=originalFonts;
  delete nativeCommon.CTextMeasurer;
 }
});
test('optical final alignment requires a successful current global plan, not merely an enabled property',()=>{
 const f=nativeFixture('aaa bbb ccc ddd');api.beginRange(f.p,f.wrap,f.pr);assert.equal(api.hasPlan(f.p),true);
 f.p.Content[0].Get_CompiledPr=()=>({RTL:true,RFonts:{Hint:0}});api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);
 assert.equal(api.active(f.p),true,'the coarse active guard remains distinct from actual supported planning');
 assert.equal(api.hasPlan(f.p),false,'RTL fallback must not receive the linked optical refinement');
});
test('a native forbidden closing punctuation cannot become the start of a planned line',()=>{
 const f=nativeFixture('aa )bb ccc');f.wrap.XLimit=f.wrap.XEnd=4;
 api.beginRange(f.p,f.wrap,f.pr);assert.equal(f.wrap.ComposerLine,null);
});
test('very long hyphenated words do not eagerly shape every pair of internal opportunities',()=>{
 const f=nativeFixture('a'.repeat(800),4);api.beginRange(f.p,f.wrap,f.pr);
 assert.ok(f.wrap.ComposerLine);assert.ok(f.shapes()<3200,'native fragment shaping must be lazy, got '+f.shapes());
});

test('an invalidated composed paragraph restarts native recalculation at its first page', { skip },async()=>{
 const source=await readFile(new URL('../validation/sources/sdkjs/word/Editor/Paragraph.js',import.meta.url),'utf8');
 const start=source.indexOf('Paragraph.prototype.Refresh_RecalcData2 = function(CurPage)');const end=source.indexOf('\nParagraph.prototype.',start+1);
 let page=null;const cx={AscWord:{LastLineAdjustment:{invalidate(){},needsWholeParagraph:()=>false},ParagraphComposer:{invalidate:()=>true,active:()=>true}}};
 const fn=vm.runInNewContext('function Paragraph(){};'+source.slice(start,end)+';Paragraph.prototype.Refresh_RecalcData2',cx);
 fn.call({Get_CompiledPr2:()=>({ParaPr:{}}),Parent:{Refresh_RecalcData2:(i,p)=>page=p},Index:0,GetRelativePage:p=>p},3);assert.equal(page,0);
});


test('hyphenation zone follows the native page geometry after positive and negative indents',()=>{
 for(const left of [2,-2]){
  const f=nativeFixture('aaa bbbbbbbbbb');f.pr.Ind.Left=left;
  for(const i of [5,9])f.p.Content[0].Content[i].isHyphenAfter=()=>true;
  Object.assign(f.wrap,{XStart:0,XLimit:10,XEnd:10,X:left,autoHyphenation:true,hyphenationZone:5,isAutoHyphenation:()=>true});
  api.beginRange(f.p,f.wrap,f.pr);
  assert.ok(f.wrap.ComposerLine);assert.equal(f.wrap.ComposerLine.state.plan.lines.length,2);
  assert.equal(f.wrap.ComposerLine.line.to,left===2?6:10);
 }
});

test('exact predecessor envelopes agree with enumeration for indents, hyphens and streak limits',()=>{
 let seed=271828;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed>>>8;};
 for(let trial=0;trial<400;trial++){
  const m=model(Array.from({length:7},()=>2+rand()%5),12,!!(rand()%2));m.firstWidth=8+rand()%7;m.hyphenLimit=rand()%3;
  for(let p=1;p<7;p++)m.points[p].hyphen=!!(rand()%2);
  let expected=Infinity;
  for(let mask=0;mask<64;mask++){
   const ends=[];for(let i=0;i<6;i++)if(mask&(1<<i))ends.push(i+1);ends.push(7);
   let from=0,previous=null,cost=0,streak=0,valid=true;
   for(let line=0;line<ends.length;line++){
    const to=ends[line],last=to===7,capacity=from===0?m.firstWidth:m.width,measure=m.measure(from,to);
    streak=m.points[to].hyphen?streak+1:0;
    if(measure.width>capacity || m.hyphenLimit&&streak>m.hyphenLimit){valid=false;break;}
    const slack=capacity-measure.width,ratio=m.justify?(measure.spaceWidth?slack/measure.spaceWidth:10*slack/capacity):2*slack/capacity;
    cost+=1;if(!last){cost+=ratio*ratio;if(previous!==null)cost+=.25*(ratio-previous)**2;}previous=ratio;from=to;
   }
   if(valid)expected=Math.min(expected,cost);
  }
  const actual=api.solve(m);if(expected===Infinity)assert.equal(actual,null);else{assert.ok(actual);assert.ok(Math.abs(actual.cost-expected)<1e-9,JSON.stringify({trial,actual:actual.cost,expected}));}
 }
});


test('speculative widths reuse identical fragments without changing plans, and expire with native recalc',()=>{
 const f=nativeFixture(('abcdefghij ').repeat(80),4),doc=f.p.GetLogicDocument();let epoch=1;doc.GetRecalcId=()=>epoch;
 api.beginRange(f.p,f.wrap,f.pr);const first=f.shapes(),expected=JSON.stringify(f.wrap.ComposerLine.state.plan);
 assert.ok(first<=40,'repeated fragments should be shaped once, got '+first);
 api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);assert.equal(f.shapes(),first);assert.equal(JSON.stringify(f.wrap.ComposerLine.state.plan),expected);
 epoch++;api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);assert.ok(f.shapes()>first,'a new native recalc must discard speculative measures');
 const count=f.shapes();f.p.Content[0].Get_CompiledPr=()=>({RFonts:{Hint:0},FontSize:12,FontFeatures:'liga=0'});api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);assert.ok(f.shapes()>count,'different typography must be measured again');
});

test('a native pagination slice checks font generation before resuming', { skip },async()=>{
 const source=await readFile(new URL('../validation/sources/sdkjs/word/Editor/Document.js',import.meta.url),'utf8');
 const start=source.indexOf('CDocument.prototype.ContinueRecalculationLoop = function(timerId)');const end=source.indexOf('\nCDocument.prototype.',start+1);let clears=0;
 const cx={performance:{now:()=>0},AscWord:{ParagraphComposer:{checkMeasures(){clears++;}}}};
 const fn=vm.runInNewContext('function CDocument(){};'+source.slice(start,end)+';CDocument.prototype.ContinueRecalculationLoop',cx);
 fn.call({FullRecalc:{Id:null,PageIndex:0},Recalculate_Page(){assert.equal(clears,1);}},null);assert.equal(clears,1);
});

test('speculative formats have a finite retention budget even with thousands of distinct runs',()=>{
 const f=nativeFixture('a'),Run=f.p.Content[0].constructor,item=f.p.Content[0].Content[0];let copies=0;
 f.p.Content=Array.from({length:4100},(_,i)=>{const run=new Run();run.Content=[item];const pr={RFonts:{Hint:0},FontSize:i,Copy(){copies++;return this;}};run.Get_CompiledPr=()=>pr;return run;});
 f.p.Content.at(-1).Content.push({Type:3});api.beginRange(f.p,f.wrap,f.pr);assert.ok(copies<=4096,'format snapshots must be bounded: '+copies);
});

test('optimized search preserves the previous optimum and deterministic breaks on 1200 varied graphs',async()=>{
 const reference=await import('./fixtures/paragraph-composer-reference.mjs');
 let seed=42;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed>>>6;};
 for(let i=0;i<1200;i++){
  const m=model(Array.from({length:8+random()%12},()=>1+random()%9),15+random()%12,!!(random()%2));m.firstWidth=8+random()%16;m.hyphenLimit=random()%4;
  for(let k=1;k<m.points.length-1;k++)m.points[k].hyphen=random()%3===0;
  const old=reference.solve(m),now=api.solve(m);assert.equal(JSON.stringify(now),JSON.stringify(old),'graph '+i);
 }
});

test('pruning preserves finite high-cost paths at native quantized space widths',()=>{
 const widths=[51,52,51,60],prefix=[0];for(const n of widths)prefix.push(prefix.at(-1)+n);
 const m={points:prefix.map((_,offset)=>({offset})),width:100,firstWidth:100,justify:true,hyphenLimit:0,
  measure:(a,b)=>({width:prefix[b]-prefix[a],spaceWidth:(b-a)*328/16384})};
 const result=api.solve(m);assert.ok(result);assert.equal(result.cost,17731605.05651398);assert.equal(result.lines.length,4);
});

test('completed paragraph models do not retain speculative shaping closures',()=>{
 const f=nativeFixture('abcdefghij abcdefghij',4);api.beginRange(f.p,f.wrap,f.pr);assert.ok(f.wrap.ComposerLine);
 assert.equal(f.wrap.ComposerLine.model.shapedWidth,undefined,'helper closes over per-slice caches and must be released after planning');
});



test('font-stream append or replacement expires measures at the same document recalc id',()=>{
 context.AscFonts={g_fonts_streams:[]};
 try {
  const f=nativeFixture(('abcdefghij ').repeat(8),4),doc=f.p.GetLogicDocument();doc.GetRecalcId=()=>1;
  api.beginRange(f.p,f.wrap,f.pr);let shapes=f.shapes();
  api.checkMeasures(doc);api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);assert.equal(f.shapes(),shapes,'unchanged streams preserve measures between native timers');
  context.AscFonts.g_fonts_streams.push({data:'new font'});api.checkMeasures(doc);api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);assert.ok(f.shapes()>shapes,'new font bytes must invalidate even at the same RecalcId');
  shapes=f.shapes();context.AscFonts.g_fonts_streams=[{data:'replacement font'}];api.checkMeasures(doc);api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);assert.ok(f.shapes()>shapes,'replacing the native stream array also expires measures');
 } finally {delete context.AscFonts;}
});

test('high-cost pruning agrees with enumerated partitions at native space quantization',()=>{
 let seed=2026;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed>>>8;};
 for(let trial=0;trial<100;trial++){
  const widths=Array.from({length:7},()=>30+rand()%40),spaces=Array.from({length:7},()=>1+rand()%400),wp=[0],sp=[0];
  for(let i=0;i<7;i++){wp.push(wp.at(-1)+widths[i]);sp.push(sp.at(-1)+spaces[i]/16384);}
  const m={points:wp.map((_,offset)=>({offset})),width:100,firstWidth:100,justify:true,hyphenLimit:0,measure:(a,b)=>({width:wp[b]-wp[a],spaceWidth:sp[b]-sp[a]})};let best=Infinity;
  for(let mask=0;mask<64;mask++){
   const ends=[];for(let i=0;i<6;i++)if(mask&(1<<i))ends.push(i+1);ends.push(7);let from=0,cost=0,prev=null,valid=true;
   for(const to of ends){const q=m.measure(from,to),last=to===7;if(q.width>100){valid=false;break;}const ratio=(100-q.width)/q.spaceWidth,own=1+(last?0:ratio*ratio);cost=(cost+own)+(prev!==null&&!last?.25*(ratio-prev)**2:0);prev=ratio;from=to;}
   if(valid)best=Math.min(best,cost);
  }
  const actual=api.solve(m);assert.ok(actual);assert.ok(Math.abs(actual.cost-best)<=16*Number.EPSILON*8*Math.max(1,best),'high-cost trial '+trial);
 }
});

test('numeric plan reuse preserves distinct paragraph state and geometry',()=>{
 const f=nativeFixture('abcdefghij abcdefghij abcdefghij',4),doc=f.p.GetLogicDocument();doc.GetRecalcId=()=>1;
 api.beginRange(f.p,f.wrap,f.pr);const expected=JSON.stringify(f.wrap.ComposerLine.state.plan),plans=api.stats(doc).plans;
 const g=nativeFixture('abcdefghij abcdefghij abcdefghij',4);g.p.Parent=doc;g.p.GetLogicDocument=()=>doc;g.p.GetTopDocumentContent=()=>doc;
 api.beginRange(g.p,g.wrap,g.pr);assert.equal(JSON.stringify(g.wrap.ComposerLine.state.plan),expected);assert.equal(api.stats(doc).plans,plans);assert.equal(api.stats(doc).planHits,1);
 assert.notEqual(f.wrap.ComposerLine.state.plan,g.wrap.ComposerLine.state.plan);
 api.clearMeasures(doc);api.invalidate(g.p);api.beginRange(g.p,g.wrap,g.pr);assert.equal(api.stats(doc).plans,plans+1);
 api.invalidate(g.p);g.wrap.XStart=1;g.wrap.XLimit=41;g.wrap.XEnd=41;g.wrap.X=1;
 api.beginRange(g.p,g.wrap,g.pr);assert.equal(api.stats(doc).plans,plans+2);
});

test('integrated optical plan reuse distinguishes line spacing and restores compact diagnostics',()=>{
 const previous=context.AscWord.ParagraphOptical,records=new WeakMap();let selected=0;
 context.AscWord.ParagraphOptical={mode:()=> 'C',select(input,model,p,plan){selected++;records.set(p,{arm:'C',changed:false,baselineCost:plan.cost,selectedCost:plan.cost});return plan;},cacheRecord:p=>records.get(p),restoreRecord(p,record,plan){records.set(p,{...record,cached:true,selectedBreaks:plan.lines.map(l=>l.to).join(',')});}};
 try{
  const a=nativeFixture('aaa bbb ccc ddd eee fff'),doc=a.p.GetLogicDocument();a.pr.Spacing={Line:1.25,LineRule:1};api.beginRange(a.p,a.wrap,a.pr);assert.equal(selected,1);
  const b=nativeFixture('aaa bbb ccc ddd eee fff');b.p.Parent=doc;b.p.GetLogicDocument=()=>doc;b.p.GetTopDocumentContent=()=>doc;b.pr.Spacing={Line:1.25,LineRule:1};api.beginRange(b.p,b.wrap,b.pr);assert.equal(selected,1);assert.equal(records.get(b.p)?.cached,true);assert.equal(records.get(b.p)?.selectedBreaks,b.wrap.ComposerLine.state.plan.lines.map(l=>l.to).join(','));
  api.invalidate(b.p);b.pr.Spacing.Line=1;api.beginRange(b.p,b.wrap,b.pr);assert.equal(selected,2,'different vertical geometry must not reuse an optical decision');
  api.invalidate(b.p);b.p.Pages=[{X:3}];api.beginRange(b.p,b.wrap,b.pr);assert.equal(selected,2,'stale Pages must not alter the optical decision');
  api.invalidate(b.p);b.wrap.XStart+=1;b.wrap.XLimit+=1;api.beginRange(b.p,b.wrap,b.pr);assert.equal(selected,3,'fresh native origin must invalidate the optical decision');
 }finally{context.AscWord.ParagraphOptical=previous;}
});

test('integrated plan cache distinguishes hyperlink eligibility in both edit directions',()=>{
 const previous=context.AscWord.ParagraphOptical,oldHyperlink=context.AscWord.ParaHyperlink;
 class Hyperlink{constructor(content){this.Content=content;}}
 context.AscWord.ParaHyperlink=Hyperlink;
 try{
  for(const startsNested of [false,true]){
   const f=nativeFixture('aaa bbb ccc ddd eee fff'),run=f.p.Content[0],saw=[];
   const end=new context.AscWord.ParaRun();end.Content=[run.Content.pop()];
   context.AscWord.ParagraphOptical={select(input,model,p,plan){saw.push(model.units.some(u=>!!u.runPath));return plan;},cacheRecord:()=>({changed:false}),restoreRecord(){}};
   const content=nested=>[...(nested?[new Hyperlink([run])]:[run]),end];
   f.p.Content=content(startsNested);api.beginRange(f.p,f.wrap,f.pr);assert.ok(f.wrap.ComposerLine);
   f.p.Content=content(!startsNested);api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);assert.ok(f.wrap.ComposerLine);
   assert.deepEqual(saw,[startsNested,!startsNested],'a structural edit must reconsider optical eligibility');
   f.p.Content=content(startsNested);api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);
   assert.equal(saw.length,2,'Undo can reuse its own structurally compatible plan');
  }
 }finally{context.AscWord.ParagraphOptical=previous;context.AscWord.ParaHyperlink=oldHyperlink;}
});

test('oversized optical metadata does not retain empty buckets beyond the cache budget',()=>{
 const previous=context.AscWord.ParagraphOptical,OldMap=context.Map,observed=[];
 context.Map=class extends OldMap{set(key,value){if(typeof key==='string'&&key.includes('optical-v1')&&Array.isArray(value))observed.push({map:this,key,value});return super.set(key,value);}};
 context.AscWord.ParagraphOptical={mode:()=> 'C',select:(input,model,p,plan)=>plan,cacheRecord:()=>({oversized:'x'.repeat(1048576)}),restoreRecord(){}};
 try{const f=nativeFixture('aaa bbb ccc ddd');api.beginRange(f.p,f.wrap,f.pr);assert.ok(f.wrap.ComposerLine);assert.equal(api.stats(f.p.GetLogicDocument()).planCacheCount,0);assert.equal(observed.filter(e=>e.map.get(e.key)===e.value&&e.value.length===0).length,0,'uncacheable payload must not retain an empty entry');}
 finally{context.Map=OldMap;context.AscWord.ParagraphOptical=previous;}
});

test('last-line layout and edit variants fit four MiB while OFF keeps one MiB',()=>{
 const previous=context.AscWord.ParagraphOptical;
 context.AscWord.ParagraphOptical={select:(input,model,p,plan)=>plan,cacheRecord:()=>({geometry:'x'.repeat(300000)}),restoreRecord(){}};
 try{
  for(const enabled of [false,true]){
   const f=nativeFixture('aaa bbb ccc ddd'),doc=f.p.GetLogicDocument();
   f.pr.LastLineAdjustment=enabled?1003001003:3001003;f.pr.Jc=3;
   const layout=line=>{api.invalidate(f.p);f.pr.Spacing={Line:line,LineRule:1};api.beginRange(f.p,f.wrap,f.pr);assert.ok(f.wrap.ComposerLine);};
   layout(1);layout(1.25);layout(1.5);layout(1.75);
   const plans=api.stats(doc).plans;
   layout(1);
   assert.equal(api.stats(doc).plans,plans+(enabled?0:1),'unchanged numeric plans must survive the active variants');
   for(let i=2;i<8;i++){
    layout(i);
    assert.ok(api.stats(doc).planCacheBytes<=(enabled?4194304:1048576));
    assert.ok(api.stats(doc).planCacheCount<=(enabled?512:256));
   }
  }
 }finally{context.AscWord.ParagraphOptical=previous;}
});

test('mixed paragraphs share the promoted document plan-cache budget',()=>{
 const previous=context.AscWord.ParagraphOptical;
 context.AscWord.ParagraphOptical={select:(input,model,p,plan)=>plan,cacheRecord:()=>({geometry:'x'.repeat(300000)}),restoreRecord(){}};
 try{
  const f=nativeFixture('aaa bbb ccc ddd'),doc=f.p.GetLogicDocument();
  f.pr.LastLineAdjustment=1003001003;f.pr.Jc=3;
  const layout=line=>{api.invalidate(f.p);f.pr.Spacing={Line:line,LineRule:1};api.beginRange(f.p,f.wrap,f.pr);};
  layout(1);layout(1.25);layout(1.5);
  const g=nativeFixture('aaa bbb ccc ddd');g.p.Parent=doc;g.p.GetLogicDocument=()=>doc;g.p.GetTopDocumentContent=()=>doc;
  Object.assign(g.pr,{LastLineAdjustment:3001003,Jc:3,Spacing:{Line:1.75,LineRule:1}});
  api.beginRange(g.p,g.wrap,g.pr);
  const plans=api.stats(doc).plans;
  layout(1);
  assert.equal(api.stats(doc).plans,plans,'an OFF paragraph must not shrink the shared cache');
  assert.ok(api.stats(doc).planCacheBytes>1048576);
 }finally{context.AscWord.ParagraphOptical=previous;}
});

test('inactive last-line metadata cannot promote the shared cache',()=>{
 const previous=context.AscWord.ParagraphOptical;
 context.AscWord.ParagraphOptical={select:(input,model,p,plan)=>plan,cacheRecord:()=>({geometry:'x'.repeat(300000)}),restoreRecord(){}};
 try{
  for(const [value,jc] of [[1003001003,0],[1003003001,3]]){
   const f=nativeFixture('aaa bbb ccc ddd'),doc=f.p.GetLogicDocument();
   f.pr.LastLineAdjustment=value;f.pr.Jc=jc;
   for(let i=0;i<4;i++){api.invalidate(f.p);f.pr.Spacing={Line:1+i/4,LineRule:1};api.beginRange(f.p,f.wrap,f.pr);}
   assert.ok(api.stats(doc).planCacheBytes<=1048576);
  }
 }finally{context.AscWord.ParagraphOptical=previous;}
});

test('a hash collision cannot reuse a different native measurement vector',()=>{
 const oldMath=context.Math;context.Math=Object.assign(Object.create(Math),{imul:()=>0});
 try {
  const f=nativeFixture('aaa bbb ccc ddd'),doc=f.p.GetLogicDocument();doc.GetRecalcId=()=>1;f.wrap.XEnd=f.wrap.XLimit=20;api.beginRange(f.p,f.wrap,f.pr);assert.equal(f.wrap.ComposerLine.state.plan.lines.length,1);
  const g=nativeFixture('aaa bbb ccc ddd');g.p.Parent=doc;g.p.GetLogicDocument=()=>doc;g.p.GetTopDocumentContent=()=>doc;g.wrap.XEnd=g.wrap.XLimit=20;
  for(const item of g.p.Content[0].Content)if(item.GetWidth)item.GetWidth=()=>2;
  api.beginRange(g.p,g.wrap,g.pr);assert.equal(g.wrap.ComposerLine.state.plan.lines.length,2);assert.equal(api.stats(doc).planHits,0);
 } finally {context.Math=oldMath;}
});

test('Undo can reuse an exact numeric plan in a one-paragraph document after native remeasurement',()=>{
 const f=nativeFixture('abcdefghij abcdefghij',4),doc=f.p.GetLogicDocument();doc.Content=[f.p];let epoch=1;doc.GetRecalcId=()=>epoch;
 api.beginRange(f.p,f.wrap,f.pr);const expected=JSON.stringify(f.wrap.ComposerLine.state.plan),plans=api.stats(doc).plans,shapes=f.shapes();
 epoch++;api.sync(doc);api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);
 assert.ok(f.shapes()>shapes,'native speculative measurements must still expire on each recalculation');
 assert.equal(JSON.stringify(f.wrap.ComposerLine.state.plan),expected);
 assert.equal(api.stats(doc).plans,plans,'identical verified input must not run the solver again');
 const item=f.p.Content[0].Content[0];item.GetWidth=()=>2;
 epoch++;api.sync(doc);api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);assert.equal(api.stats(doc).plans,plans+1,'an edited native advance must invalidate the plan');
 item.GetWidth=()=>1;
 epoch++;api.sync(doc);api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);assert.equal(api.stats(doc).plans,plans+1,'Undo must recover the previous exact plan');
 assert.equal(JSON.stringify(f.wrap.ComposerLine.state.plan),expected);
});

test('plan reuse across native recalculations rejects new fonts and changed font streams',()=>{
 context.AscFonts={g_fonts_streams:[]};
 try {
  const f=nativeFixture('abcdefghij abcdefghij',4),doc=f.p.GetLogicDocument();let epoch=1;doc.GetRecalcId=()=>epoch;
  api.beginRange(f.p,f.wrap,f.pr);let plans=api.stats(doc).plans;
  f.p.Content[0].Get_CompiledPr=()=>({RFonts:{Hint:0},FontSize:14,FontFeatures:'liga=0'});
  epoch++;api.sync(doc);api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);assert.equal(api.stats(doc).plans,++plans,'equal prefix widths do not prove equal same-word shaping under a different format');
  epoch++;api.sync(doc);api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);assert.equal(api.stats(doc).plans,plans,'unchanged native typography can reuse the plan');
  context.AscFonts.g_fonts_streams.push({data:'new font'});
  epoch++;api.sync(doc);api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);assert.equal(api.stats(doc).plans,++plans);
  context.AscFonts.g_fonts_streams=[];
  epoch++;api.sync(doc);api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);assert.equal(api.stats(doc).plans,++plans);
 } finally {delete context.AscFonts;}
});

test('numeric plan retention stays bounded and continues accepting recent edits after rotation',()=>{
 const f=nativeFixture('aa bb cc dd ee ff gg hh'),doc=f.p.GetLogicDocument();let epoch=1,width=1;doc.GetRecalcId=()=>epoch;
 f.p.Content[0].Content[0].GetWidth=()=>width;
 for(let i=0;i<600;i++){
  width=1+i/4096;epoch++;api.sync(doc);api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);
  assert.ok(f.wrap.ComposerLine);assert.ok(api.stats(doc).planCacheBytes<=1048576);assert.ok(api.stats(doc).planCacheCount<=256);
 }
 const plans=api.stats(doc).plans,expected=JSON.stringify(f.wrap.ComposerLine.state.plan);
 epoch++;api.sync(doc);api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);
 assert.equal(api.stats(doc).plans,plans,'the retained recent edit remains reusable after two rotations');
 assert.equal(JSON.stringify(f.wrap.ComposerLine.state.plan),expected);
 api.clearMeasures(doc);api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);assert.equal(api.stats(doc).plans,plans+1,'explicit cache reset expires numeric plans too');
});

test('a ten-thousand-character paragraph retains both edit and Undo plans within the one-MiB budget',()=>{
 const f=nativeFixture(('abcdefghij ').repeat(909),4),doc=f.p.GetLogicDocument();doc.Content=[f.p];let epoch=1,width=1;doc.GetRecalcId=()=>epoch;
 f.p.Content[0].Content[0].GetWidth=()=>width;
 api.beginRange(f.p,f.wrap,f.pr);const expected=JSON.stringify(f.wrap.ComposerLine.state.plan);
 width=2;epoch++;api.sync(doc);api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);const plans=api.stats(doc).plans;
 width=1;epoch++;api.sync(doc);api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);
 assert.equal(api.stats(doc).plans,plans,'the edited plan must not evict the Undo plan at this representative length');
 assert.ok(api.stats(doc).planCacheBytes<=1048576);assert.equal(JSON.stringify(f.wrap.ComposerLine.state.plan),expected);
});

test('the native Word15 space-condensation policy can keep two words on a justified line',()=>{
 const f=nativeFixture('aaaa bbbb cccc');f.pr.Jc=3;f.wrap.XLimit=f.wrap.XEnd=8.95;f.wrap.IsCondensedSpaces=()=>true;
 context.AscWord.TEXTWIDTH_DIVIDER=16384;for(const item of f.p.Content[0].Content)if(item.Type===2)item.WidthOrigin=16384;
 api.beginRange(f.p,f.wrap,f.pr);let plan=f.wrap.ComposerLine.state.plan;
 assert.equal(plan.lines.length,2,'native space contraction must be considered before breaking the paragraph into three lines');
 assert.equal(plan.lines[0].to,10);assert.equal(plan.lines[0].width,9);assert.equal(plan.lines[0].condense,true);
 assert.ok(Math.abs(plan.cost-2.0025)<1e-9,'cost uses signed deviation from the original space, not an artificial zero badness');
 const space=f.wrap.ComposerLine.model.units[4].item;space.GetWidth=()=>.92;
 f.wrap.LineBreakPos={IsEqual:p=>JSON.stringify(p.Data)==='[0,10]'};f.wrap.XRange=0;
 assert.equal(api.endRange(f.p,f.wrap),true,'the native condensed width fits while original advances still match the planned natural width');
 space.GetWidth=()=>1;api.invalidate(f.p);f.wrap.IsCondensedSpaces=()=>false;api.beginRange(f.p,f.wrap,f.pr);plan=f.wrap.ComposerLine.state.plan;
 assert.equal(plan.lines.length,3,'legacy/non-condensed compatibility retains its existing breaks');
});

test('native condensation uses the final word-dependent bound rather than permitting twenty-five percent everywhere',()=>{
 const f=nativeFixture('aaaa bbbb cccc');f.pr.Jc=3;f.wrap.XLimit=f.wrap.XEnd=8.9;f.wrap.IsCondensedSpaces=()=>true;
 context.AscWord.TEXTWIDTH_DIVIDER=16384;for(const item of f.p.Content[0].Content)if(item.Type===2)item.WidthOrigin=16384;
 api.beginRange(f.p,f.wrap,f.pr);assert.equal(f.wrap.ComposerLine.state.plan.lines.length,3,'the native strict inequality rejects the exact contraction floor, including the preceding space');
});

test('space gaps cannot reuse a plan that relied on scaling the entire original advance',()=>{
 const f=nativeFixture('aaaa bbbb cccc');f.pr.Jc=3;f.wrap.XLimit=f.wrap.XEnd=8.95;f.wrap.IsCondensedSpaces=()=>true;
 context.AscWord.TEXTWIDTH_DIVIDER=16384;for(const item of f.p.Content[0].Content)if(item.Type===2)item.WidthOrigin=16384;
 api.beginRange(f.p,f.wrap,f.pr);assert.equal(f.wrap.ComposerLine.state.plan.lines.length,2);
 f.p.Content[0].Content[4].WidthOrigin=8192;api.sync(f.p.GetLogicDocument());api.invalidate(f.p);api.beginRange(f.p,f.wrap,f.pr);
 assert.equal(f.wrap.ComposerLine.state.plan.lines.length,3,'same total advances with script gaps must use the unchanged native constraints');
});

test('native contraction can fit a selected hyphen while retaining its native advance',()=>{
 const f=nativeFixture('aaaa bbbbbbbb cccc',100);f.pr.Jc=3;f.wrap.XLimit=f.wrap.XEnd=10.95;f.wrap.IsCondensedSpaces=()=>true;
 context.AscWord.TEXTWIDTH_DIVIDER=16384;for(const item of f.p.Content[0].Content)if(item.Type===2)item.WidthOrigin=16384;
 f.p.Content[0].Content[8].isHyphenAfter=()=>true;f.wrap.getAutoHyphenWidth=()=>2;
 api.beginRange(f.p,f.wrap,f.pr);const plan=f.wrap.ComposerLine.state.plan;
 assert.equal(plan.lines[0].to,9);assert.equal(plan.lines[0].hyphen,true);assert.equal(plan.lines[0].condense,true);assert.equal(plan.lines[0].width,11);
});

test('signed native spacing costs agree with exhaustive legal partitions',()=>{
 let seed=20261101;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed>>>8;};
 for(let trial=0;trial<200;trial++){
  const widths=Array.from({length:7},()=>3+rand()%9),m=model(widths,8+rand()%16),native=m.measure;m.firstWidth=8+rand()%16;
  m.measure=(a,b)=>{const v=native(a,b),cap=a===0?m.firstWidth:m.width,reduction=.25*Math.min(12.5,widths[b-1])/12.5*v.spaceWidth;return {width:v.width>cap+.001&&v.width-reduction<cap-.001?cap:v.width,naturalWidth:v.width,spaceWidth:v.spaceWidth,minimumWidth:0};};
  let best=Infinity;
  for(let mask=0;mask<64;mask++){
   const ends=[];for(let i=0;i<6;i++)if(mask&(1<<i))ends.push(i+1);ends.push(7);let a=0,cost=0,previous=null,valid=true;
   for(const b of ends){const cap=a===0?m.firstWidth:m.width,v=m.measure(a,b),last=b===7;if(v.width>cap+.001){valid=false;break;}const slack=cap-v.naturalWidth,ratio=v.spaceWidth>0?slack/v.spaceWidth:10*slack/cap;cost+=1+(last?0:ratio*ratio)+(previous!==null&&!last?.25*(ratio-previous)**2:0);previous=ratio;a=b;}
   if(valid)best=Math.min(best,cost);
  }
  const actual=api.solve(m);if(best===Infinity)assert.equal(actual,null);else{assert.ok(actual);assert.ok(Math.abs(actual.cost-best)<1e-9,'signed-cost graph '+trial);}
 }
});

test('native descriptor lookup preserves the frozen measurement and complete plans',async()=>{
 const reference=await import('./fixtures/paragraph-composer-reference.mjs');let seed=17;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed>>>7;};
 for(let i=0;i<60;i++){
  const text=Array.from({length:20},()=> 'abcdefghijklm'.slice(0,2+random()%12)).join(' '),f=nativeFixture(text,4);const width=15+random()%20;
  f.wrap.XLimit=f.wrap.XEnd=width;f.pr.Ind.FirstLine=random()%4;f.wrap.X=f.pr.Ind.FirstLine;f.pr.Jc=random()%2?3:0;
  api.beginRange(f.p,f.wrap,f.pr);assert.ok(f.wrap.ComposerLine);const current=f.wrap.ComposerLine;
  const expected=reference.solve(reference.nativeInput(current.model,f.wrap,f.pr));assert.equal(JSON.stringify(current.state.plan),JSON.stringify(expected),'native corpus '+i);
 }
});

test('a smaller later native prefix remains feasible after an earlier hyphen overflows',async()=>{
 const reference=await import('./fixtures/paragraph-composer-reference.mjs'),f=nativeFixture('abcdefgh',2),items=f.p.Content[0].Content;
 for(const item of items)if(item.GetWidth){item.GetWidth=()=>item.tempWidth??1;item.ResetTemporaryGrapheme=()=>{delete item.tempWidth;};}
 f.p.ShapeTextInRange=(a,b)=>{const from=a.Data[1],to=b.Data[1];let total=to-from;if(from===0&&to===4)total=6;if(from===0&&to===6)total=3;for(let i=from;i<to;i++)items[i].tempWidth=total/(to-from);};
 f.wrap.XLimit=f.wrap.XEnd=5;api.beginRange(f.p,f.wrap,f.pr);assert.ok(f.wrap.ComposerLine);const current=f.wrap.ComposerLine;
 assert.equal(current.line.to,6);assert.equal(JSON.stringify(current.state.plan),JSON.stringify(reference.solve(reference.nativeInput(current.model,f.wrap,f.pr))));
});


test('native edge measurements reuse one scratch result without retaining aliases in plans',async()=>{
 const source=await readFile(new URL('../extensions/paragraph-composer/engine.js',import.meta.url),'utf8');
 const current=context.AscWord.ParagraphComposer;let calls=0,objects=new Set();
 context.__observeMeasure=input=>{const original=input.measure;input.measure=(...args)=>{const result=original(...args);if(result){calls++;objects.add(result);}return result;};};
 try {
  vm.runInNewContext(source.replace('function solve(input) {','function solve(input) { window.__observeMeasure(input);'),context);
  const f=nativeFixture(('abcdefghij ').repeat(12),4);context.AscWord.ParagraphComposer.beginRange(f.p,f.wrap,f.pr);
  assert.ok(f.wrap.ComposerLine);assert.ok(calls>100);assert.equal(objects.size,1,'native hot loop must not allocate one result per edge');
  const plan=f.wrap.ComposerLine.state.plan,reference=await import('./fixtures/paragraph-composer-reference.mjs');
  assert.equal(JSON.stringify(plan),JSON.stringify(reference.solve(reference.nativeInput(f.wrap.ComposerLine.model,f.wrap,f.pr))));
  for(const result of objects)result.width=-100;
  assert.ok(plan.lines.every(line=>line.width>=0),'plans store numeric values, never the scratch result');
 } finally {context.AscWord.ParagraphComposer=current;delete context.__observeMeasure;}
});


test('native metric buffers use bounded double and index storage without changing plans',async()=>{
 const f=nativeFixture(('abcdefghij ').repeat(80),4);api.beginRange(f.p,f.wrap,f.pr);assert.ok(f.wrap.ComposerLine);
 const m=f.wrap.ComposerLine.model;
 assert.ok(m.prefix instanceof Float64Array);assert.ok(m.spaces instanceof Float64Array);
 assert.ok(m.wordStart instanceof Uint32Array);assert.ok(m.wordEnd instanceof Uint32Array);
 assert.equal(m.prefix.length,m.units.length+1);assert.equal(m.spaces.length,m.units.length+1);
 assert.equal(m.prefix.byteLength+m.spaces.byteLength+m.wordStart.byteLength+m.wordEnd.byteLength,24*m.units.length+16);
 const reference=await import('./fixtures/paragraph-composer-reference.mjs');assert.equal(JSON.stringify(f.wrap.ComposerLine.state.plan),JSON.stringify(reference.solve(reference.nativeInput(m,f.wrap,f.pr))));
});

test('cached lines read compiled style flags without reading document metadata and observe style replacement',()=>{
 const f=nativeFixture('aaa bbb ccc ddd'),doc=f.p.GetLogicDocument();let reads=0;
 doc.CustomProperties.getAllProperties=()=>{reads++;throw Error('metadata read in layout');};api.beginRange(f.p,f.wrap,f.pr);
 for(let i=0;i<100;i++)api.beginRange(f.p,f.wrap,f.pr);assert.equal(reads,0);
 f.pr.ParagraphComposer=false;api.beginRange(f.p,f.wrap,f.pr);assert.equal(f.wrap.ComposerLine,null);
 f.pr.ParagraphComposer=true;api.beginRange(f.p,f.wrap,f.pr);assert.ok(f.wrap.ComposerLine);
});

test('width adjustment is opt-in and only applies to optimized justified paragraphs', () => {
 const pr = {ParagraphComposer: true, Jc: 3};
 assert.equal(api.configuration(pr).widthAdjustment, 0);
 assert.equal(api.configuration({...pr, ComposerWidthAdjustment: 9}).widthAdjustment, .02);
 assert.equal(api.configuration({...pr, ComposerWidthAdjustment: 9, Jc: 0}).widthAdjustment, 0);
 assert.equal(api.configuration({...pr, ComposerWidthAdjustment: 9, ParagraphComposer: false}).widthAdjustment, 0);
});

test('a legal break may use at most 2 percent, and a loose line uses less extra spacing', () => {
 assert.equal(typeof api.fitWidth, 'function');
 assert.equal(api.fitWidth(102.1, 100, 4, false), .98);
 assert.equal(api.fitWidth(102.1, 100, 4, false) * 102.1 > 100, true, 'an impossible fit stays rejected by the planner');
 assert.equal(api.fitWidth(101.5, 100, 4, false), .985);
 const expansion = api.fitWidth(96, 100, 4, false);
 assert.ok(expansion > 1 && expansion <= 1.02);
 assert.ok(96 * expansion < 100);
 assert.equal(api.fitWidth(96, 100, 4, true), 1);
 assert.equal(api.fitWidth(100, 100, 4, false), 1);
 assert.equal(api.fitWidth(102, 100, 4, false, .005), .995);
 assert.equal(api.configuration({ParagraphComposer: true, Jc: 3, ComposerWidthAdjustment: 3}).widthAdjustment, .005);
});

test('the native planner can pull another word up using a measured width alternative', () => {
 const point = i => ({offset:i, hyphen:false});
 const edges = new Map([
  ['0:1', {width:88, spaceWidth:6}],
  ['0:2', {width:99.47, naturalWidth:99.47, spaceWidth:7, widthScale:.98, widthPenalty:.10}],
  ['1:2', {width:14, spaceWidth:0}],
  ['1:3', {width:89, spaceWidth:4}],
  ['2:3', {width:75, spaceWidth:2}],
 ]);
 const m = {points:[0,1,2,3].map(point), width:100, firstWidth:100, justify:true, widthAdjustment:true,
  measure:(a,b)=>edges.get(a+':'+b)};
 const plan = api.solve(m);
 assert.deepEqual(Array.from(plan.lines, l => l.to), [2,3]);
 assert.equal(plan.lines[0].widthScale, .98);
 assert.ok(Math.abs(plan.cost - (2 + .10 + (.53 / 7) ** 2)) < 1e-10);
});
