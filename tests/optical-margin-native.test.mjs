import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Paragraph_Recalculate.js');

const cx={AscWord:{},AscCommon:{align_Left:0,align_Justify:3}};cx.window=cx;
vm.runInNewContext(readFileSync('extensions/paragraph-composer/engine.js','utf8'),cx);
const api=cx.AscWord.ParagraphComposer;
test('greedy planning uses the farthest legal fitting edge and respects hyphen limits',()=>{
 assert.equal(typeof api.greedy,'function');
 const input={points:[{offset:0},{offset:1,hyphen:true},{offset:2,hyphen:true},{offset:3},{offset:4}],firstWidth:5,width:5,hyphenLimit:1,measure:(a,b)=>({width:(b-a)*2,spaceWidth:1})};
 assert.deepEqual(Array.from(api.greedy(input).lines,l=>[l.from,l.to]),[[0,2],[2,4]]);
 input.width=2;input.firstWidth=2;assert.equal(api.greedy(input),null,'consecutive forbidden hyphens are not silently selected');
});
test('native alignment expands its working width and shifts the same published geometry used by selection', { skip },()=>{
 const src=readFileSync('validation/sources/sdkjs/word/Editor/Paragraph_Recalculate.js','utf8');
 const start=src.indexOf('Paragraph.prototype.private_RecalculateLineAlign '),end=src.indexOf('\nParagraph.prototype.',start+1);
 let captured;
 const range={StartPos:0,EndPos:0,X:20,XEnd:30,W:9},line={Ranges:[range],Info:0};
 const counter={beginRange(){},endRange(){},SpacesLeftW:0,getJustifyWords:()=>2,getJustifySpaces:()=>1};
 const align={RecalcResult:1,beginPage(){},beginRange(r,cr,cl,x,c,jw,js){captured={x,space:js};r.XVisible=x;},endRange(){range.XEndVisible=captured.x+9+captured.space;},canContinue:()=>true};
 const context={Paragraph:function(){},AscCommon:{align_Left:0,align_Justify:3},AscWord:{ParagraphComposer:{opticalEdges:()=>({left:.2,right:.3})}},align_Left:0,align_Justify:3,align_Right:2,align_Center:1,recalcresult_NextElement:1,paralineinfo_End:1,paralineinfo_BadLeftTab:2};
 vm.runInNewContext(src.slice(start,end),context);
 const paragraph={Lines:[line],Content:[{recalculateRangeWidth(){},recalculateRangeAlign(){}}],Check_Range_OnlyMath:()=>null,bFromDocument:true};
 const wrap={getCounterState:()=>counter,getAlignState:()=>align,XStart:20,isDocumentEditor:()=>true};
 context.Paragraph.prototype.private_RecalculateLineAlign.call(paragraph,0,0,wrap,{Jc:3},false);
 assert.ok(Math.abs(captured.x-19.8)<1e-9);assert.ok(Math.abs(captured.space-1.5)<1e-9);
 assert.ok(Math.abs(range.XEndVisible-30.3)<1e-9);assert.equal(range.X,20);assert.equal(range.XEnd,30);
 wrap.XStart=0;
 context.Paragraph.prototype.private_RecalculateLineAlign.call(paragraph,0,0,wrap,{Jc:3},false,{left:.4,right:.1,xStart:20});
 assert.ok(Math.abs(captured.x-19.6)<1e-9);assert.ok(Math.abs(captured.space-1.5)<1e-9);
 assert.ok(Math.abs(line.X+.4)<1e-9);
 line.Info=1;context.Paragraph.prototype.private_RecalculateLineAlign.call(paragraph,0,0,wrap,{Jc:3},false);assert.equal(captured.space,0,'last line must stay unexpanded');
});
test('a hyphenated suffix uses its reshaped first grapheme rather than the unbroken word edge',()=>{
 let hyphenGlyphReads=0,hyphenWidthReads=0;
 const measurer={m_oLastFont:{SetUpName:'Font',SetUpSize:12,SetUpStyle:0,SetUpDpi:72},SetFontInternal(){},GetGraphemeByUnicode:()=>{hyphenGlyphReads++;return 45;}};
 const cx={AscWord:{},AscCommon:{CTextMeasurer:class{Init(){}},g_oTextMeasurer:measurer,align_Left:0,align_Justify:3},AscBidi:{FLAG:{RTL:2}},para_Text:1,para_Space:2,para_End:3,
 AscFonts:{GetGraphemeCodePoints:()=>[65],GetGraphemeWidth:()=>1/12,GetGraphemeBBox:(g,size,dpi)=>({minX:(g===66?0:.2)*size/12*dpi/25.4,maxX:(g===66?.6:.8)*size/12*dpi/25.4})}};cx.window=cx;
 vm.runInNewContext(readFileSync('extensions/paragraph-composer/engine.js','utf8').replace('window.AscWord.OpticalMarginAlignment =','window.__collect = collect;window.AscWord.OpticalMarginAlignment ='),cx);
 cx.AscWord.CParagraphContentPos=class{constructor(){this.Data=[];}Add(n){this.Data.push(n);}};
 let fontSize=12,epoch=0;
 class Run{constructor(){this.Content=[];}IsMathRun(){return false;}Get_CompiledPr(){return {FontSize:fontSize,RFonts:{Hint:0},GetFontInfo:()=>({Name:'Font',Style:0})};}Recalculate_MeasureContent(){}}
 cx.AscWord.ParaRun=Run;const run=new Run();
 let codePointReads=0;
 for(let i=0;i<9;i++)run.Content.push({Type:1,glyph:65,Flags:(12*64)<<16,GetWidth:()=>1,GetCodePoint:()=>{codePointReads++;return 65;},GetGrapheme(){return this.glyph;},ResetTemporaryGrapheme(){this.glyph=65;},ResetTemporaryHyphenAfter(){},getBidiType:()=>0,IsSpaceAfter:()=>false,IsSpaceBefore:()=>false,CanBeAtEndOfLine:()=>true,CanBeAtBeginOfLine:()=>true,isHyphenAfter:()=>[2,5].includes(i),IsLigatureContinue:()=>false});run.Content.push({Type:3});
 const doc={GetRecalcId:()=>epoch,CustomProperties:{getAllProperties:()=>[]}},p={Content:[run],GetLogicDocument:()=>doc,ShapeTextInRange(from){if(from.Data[1]>0)run.Content[from.Data[1]].glyph=66;}};
 const wrap={isAutoHyphenation:()=>true,getAutoHyphenWidth:()=>{hyphenWidthReads++;return fontSize/12;}};
 const fullIntensity=cx.AscWord.ParagraphComposer.configuration({OpticalMarginAlignment:true}).intensity;
 const model=cx.__collect(p,wrap,true,fullIntensity);
 assert.ok(Math.abs(model.opticalLeft[3]-.048)<1e-9,'suffix shaping changes the optical first edge');
 assert.equal(run.Content[3].glyph,65,'speculative shaping must release temporary glyphs');
 const before=codePointReads;
 for(let i=0;i<100;i++)assert.equal(model.shapedWidth(0,3),3);
 assert.equal(codePointReads,before,'cached width-only fragments do not rescan author text or measure unused optical edges');
 assert.equal(hyphenWidthReads,1,'identical native hyphen widths share the scoped formatting cache');
 assert.equal(hyphenGlyphReads,1,'identical optical hyphens do not reload the same native glyph');
 fontSize=24;for(const i of run.Content)if(i.Type===1)i.Flags=(fontSize*64)<<16;
 const resized=cx.__collect(p,wrap,true,fullIntensity);
 assert.equal(resized.hyphens.get(3),2);assert.equal(hyphenWidthReads,2);assert.equal(hyphenGlyphReads,2);
 epoch++;cx.__collect(p,wrap,true,fullIntensity);
 assert.equal(hyphenWidthReads,3,'a new native recalc expires the cached hyphen width');
 assert.equal(hyphenGlyphReads,3,'a new native recalc expires the cached hyphen geometry');
});
test('native decomposed accents and precomposed characters have equal right optical margins',()=>{
 function collect(text){
  const measurer={m_oLastFont:{SetUpName:'Font',SetUpSize:12,SetUpStyle:0,SetUpDpi:72},SetFontInternal(){}};
  const cx={AscWord:{},AscCommon:{CTextMeasurer:class{Init(){}},g_oTextMeasurer:measurer},AscBidi:{FLAG:{RTL:2}},para_Text:1,para_Space:2,para_End:3,
   AscFonts:{NO_GRAPHEME:0,GetGraphemeCodePoints:()=>[65,0x301],GetGraphemeWidth:()=>1/12,GetGraphemeBBox:(g,size,dpi)=>({minX:.2*size/12*dpi/25.4,maxX:.8*size/12*dpi/25.4})}};cx.window=cx;
  vm.runInNewContext(readFileSync('extensions/paragraph-composer/engine.js','utf8').replace('window.AscWord.OpticalMarginAlignment =','window.__collect = collect;window.AscWord.OpticalMarginAlignment ='),cx);
  class Run{IsMathRun(){return false;}Get_CompiledPr(){return {RFonts:{Hint:0}};}Recalculate_MeasureContent(){}}
  cx.AscWord.ParaRun=Run;const run=new Run();
  run.Content=Array.from(text,(c,i)=>({Type:1,Flags:(12*64)<<16,GetWidth:()=>1/text.length,GetCodePoint:()=>c.codePointAt(0),GetGrapheme:()=>i===0?65:0,IsCombiningMark:()=>i>0,ResetTemporaryGrapheme(){},ResetTemporaryHyphenAfter(){},getBidiType:()=>0,IsSpaceAfter:()=>false,IsSpaceBefore:()=>false,CanBeAtEndOfLine:()=>true,CanBeAtBeginOfLine:()=>true}));run.Content.push({Type:3});
  const fullIntensity=cx.AscWord.ParagraphComposer.configuration({OpticalMarginAlignment:true}).intensity;
  const doc={CustomProperties:{getAllProperties:()=>[]}};return cx.__collect({Content:[run],GetLogicDocument:()=>doc},{isAutoHyphenation:()=>false},true,fullIntensity);
 }
 const composed=collect('Á'),decomposed=collect('A\u0301');
 assert.ok(composed.opticalRight[1]>0);assert.equal(decomposed.opticalRight[2],composed.opticalRight[1]);assert.equal(decomposed.opticalLeft[0],composed.opticalLeft[0]);
});
