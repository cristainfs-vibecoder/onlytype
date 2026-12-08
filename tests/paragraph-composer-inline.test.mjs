import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Paragraph_Recalculate.js');
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function fixture() {
 const cx={AscWord:{},AscCommon:{align_Left:0,align_Justify:3},AscBidi:{FLAG:{RTL:2}},para_Text:1,para_Space:2,para_End:4,para_Drawing:22,reviewtype_Common:0};cx.window=cx;
 class Pos{constructor(){this.Data=[];}Add(n){this.Data.push(n);}Get(n){return this.Data[n];}IsEqual(p){return JSON.stringify(this.Data)===JSON.stringify(p.Data);}}
 class Run{constructor(text=''){this.Content=Array.from(text,c=>element(c));this.StartLine=0;this.StartRange=0;}IsMathRun(){return false;}Get_CompiledPr(){return {RFonts:{Hint:0}};}Recalculate_MeasureContent(){}protected_GetRangeEndPos(){return this.Content.length;}}
 class Link{constructor(...runs){this.Content=runs;}}
 class Endnote{constructor(){this.Type=73;this.width=1;}GetCodePoint(){return 0;}GetWidth(){return this.width;}IsSpaceAfter(){return false;}IsSpaceBefore(){return false;}CanBeAtEndOfLine(){return true;}CanBeAtBeginOfLine(){return true;}isHyphenAfter(){return false;}}
 function element(c){return{Type:c===' '?2:1,GetCodePoint:()=>c.codePointAt(0),GetWidth:()=>1,getBidiType:()=>0,ResetTemporaryGrapheme(){},ResetTemporaryHyphenAfter(){},ResetCondensedWidth(){},IsSpaceAfter:()=>false,IsSpaceBefore:()=>false,CanBeAtEndOfLine:()=>true,CanBeAtBeginOfLine:()=>true,isHyphenAfter:()=>false,IsLigatureContinue:()=>false};}
 Object.assign(cx.AscWord,{ParaRun:Run,ParaHyperlink:Link,CRunEndnoteReference:Endnote,CParagraphContentPos:Pos});
 vm.runInNewContext(fs.readFileSync('extensions/paragraph-composer/engine.js','utf8'),cx);
 const api=cx.AscWord.ParagraphComposer,doc={DrawingObjects:{drawingObjects:[]}},pr={ParagraphComposer:true,Jc:0,Ind:{Left:0,Right:0,FirstLine:0}};
 const end=new Run();end.Content.push({Type:4});
 const p={Parent:doc,Content:[],GetLogicDocument:()=>doc,GetTopDocumentContent:()=>doc,IsTableCellContent:()=>false,Is_Inline:()=>true,Get_SectionPr(){},Get_SectPr:()=>({GetColumnCount:()=>1,GetGutter:()=>0}),Get_CompiledPr2:()=>({ParaPr:pr}),ShapeTextInRange(){}};
 const wrap={XStart:0,XLimit:7,XEnd:7,X:0,XRange:0,Line:0,Range:0,RangesCount:0,isAutoHyphenation:()=>false,LineBreakPos:new Pos()};
 return{api,p,pr,wrap,Run,Link,Endnote,end,Pos,doc};
}

test('hyperlink text participates in line planning and preserves the full native endpoint',()=>{
 const f=fixture();f.p.Content=[new f.Run('aa '),new f.Link(new f.Run('bb cc dd')),f.end];
 assert.equal(f.api.active(f.p),true,'a text hyperlink must not disable the entire paragraph');
 f.api.beginRange(f.p,f.wrap,f.pr);
 assert.ok(f.wrap.ComposerLine,'linked words must receive a real line plan');
 const current=f.wrap.ComposerLine;
 // Seven columns fit “aa bb ”; the next word begins inside the link.
 assert.equal(current.line.to,6);
 f.wrap.LineBreakPos.Data=[1,0,3];
 assert.equal(f.api.endRange(f.p,f.wrap),true,'native nested positions must match, without removing the link');
 assert.equal(f.p.Content[1].Content[0].Content.length,8);
});

test('an endnote reference contributes its native advance without detaching from its word',()=>{
 const f=fixture(),run=new f.Run('aa bb');const note=new f.Endnote();run.Content.push(note,...new f.Run(' cc dd').Content);
 f.p.Content=[run,f.end];
 assert.equal(f.api.active(f.p),true,'a native endnote reference must not disable paragraph composition');
 f.api.beginRange(f.p,f.wrap,f.pr);
 assert.ok(f.wrap.ComposerLine);
 assert.equal(f.wrap.ComposerLine.line.to,7);
 assert.equal(f.wrap.ComposerLine.line.width,6,'the reference advance belongs to the first line');
 note.width=3;
 f.wrap.LineBreakPos.Data=[0,7];
 assert.equal(f.api.endRange(f.p,f.wrap),true,'finish native measurement after a reference changes');
 f.wrap.End=true;assert.equal(f.api.endRange(f.p,f.wrap),false);f.api.restartPage(f.p,0);f.wrap.End=false;
 f.api.beginRange(f.p,f.wrap,f.pr);
 assert.ok(f.wrap.ComposerLine,'the next native pass must rebuild after numbering, rather than abandon composition');
 assert.equal(f.wrap.ComposerLine.line.to,3,'the referenced word moves intact to the next line');
});

test('unknown inline containers retain native layout',()=>{
 const f=fixture();f.p.Content=[{Content:[new f.Run('aa bb')],Type:999},f.end];
 assert.equal(f.api.active(f.p),false);f.api.beginRange(f.p,f.wrap,f.pr);assert.equal(f.wrap.ComposerLine,null);
});

test('a renumbered endnote cannot reuse the old shaped hyphen suffix width',()=>{
 const f=fixture(),run=new f.Run('abcdefgh'),note=new f.Endnote();run.Content.push(note);f.p.Content=[run,f.end];
 run.Content[3].isHyphenAfter=()=>true;f.wrap.isAutoHyphenation=()=>true;f.wrap.getAutoHyphenWidth=()=>1;
 f.wrap.XLimit=f.wrap.XEnd=6;f.api.beginRange(f.p,f.wrap,f.pr);
 assert.equal(f.wrap.ComposerLine.state.plan.lines[1].width,5);
 note.width=2;f.wrap.Line=1;f.api.beginRange(f.p,f.wrap,f.pr);f.wrap.End=true;assert.equal(f.api.endRange(f.p,f.wrap),false);
 f.api.restartPage(f.p,0);f.wrap.Line=0;f.wrap.End=false;
 f.api.beginRange(f.p,f.wrap,f.pr);
 assert.equal(f.wrap.ComposerLine.state.plan.lines[1].width,6,'four letters plus the updated two-column reference must fill six columns');
});

test('several changing references finish native measurement before one paragraph replan',()=>{
 const f=fixture(),run=new f.Run(),notes=[];
 for(let i=0;i<30;i++){run.Content.push(...new f.Run('aa').Content);const note=new f.Endnote();notes.push(note);run.Content.push(note,...new f.Run(' ').Content);}
 f.p.Content=[run,f.end];f.api.beginRange(f.p,f.wrap,f.pr);notes[0].width=3;
 assert.equal(f.api.endRange(f.p,f.wrap),true,'the first changed reference must not restart the paragraph before later notes are measured');
 f.wrap.Line=1;f.api.beginRange(f.p,f.wrap,f.pr);assert.equal(f.wrap.ComposerLine,null,'the remainder of the pass uses native measurement');
 for(const note of notes)note.width=3;
 f.wrap.End=true;assert.equal(f.api.endRange(f.p,f.wrap),false,'replan only after the native paragraph reaches its end');
 assert.equal(f.api.restartPage(f.p,2),true);assert.equal(f.api.restartPage(f.p,1),true);assert.equal(f.api.restartPage(f.p,0),false);
 f.wrap.Line=0;f.wrap.End=false;f.api.beginRange(f.p,f.wrap,f.pr);assert.ok(f.wrap.ComposerLine);
 assert.equal(f.api.stats(f.doc).plans,2,'thirty changed references require one replacement plan, not thirty');
});

function recalculateLocal(f, {sameBounds = true, editedLines = 1, retry = false} = {}) {
 const source=fs.readFileSync('validation/sources/sdkjs/word/Editor/Paragraph_Recalculate.js','utf8');
 const start=source.indexOf('Paragraph.prototype.Recalculate_FastWholeParagraph = function');
 const end=source.indexOf('\nParagraph.prototype.',start+1);
 const context={AscCommon:{align_Justify:3},AscWord:{ParagraphComposer:f.api},recalcresult_NextElement:1,recalcresult_CurPage:4,paralineinfo_BreakPage:2,paralineinfo_BreakRealPage:4};
 context.window=context;
 vm.runInNewContext(fs.readFileSync('extensions/paragraph-composer/last-line.js','utf8'),context);
 const fn=vm.runInNewContext('function Paragraph(){};'+source.slice(start,end)+';Paragraph.prototype.Recalculate_FastWholeParagraph',context);
 const modes=[];
 if(retry) context.AscWord.LastLineAdjustment.isRewinding=()=>modes.length===1;
 Object.assign(f.doc,{IsHdrFtr:()=>false,Check_AutoFit:()=>false,IsTrackRevisions:()=>false,FullRecalc:{Id:null}});
 Object.assign(f.p,{
  Pages:[{Bounds:{Compare:()=>sameBounds},StartLine:0}],Lines:[{Info:0}],
  SetIsRecalculated(){},GetEndInfo:()=>({Copy:()=>({}),IsEqual:()=>true}),
  Recalculate_Page(page, start, isFast){modes.push(isFast);this.Lines=Array.from({length:editedLines},()=>({Info:0}));return retry&&modes.length===1?65540:1;},GetAbsolutePage:()=>7
 });
 return {pages:Array.from(fn.call(f.p)),modes};
}

function composedFixture() {
 const f=fixture();
 Object.assign(f.pr,{Jc:3,OpticalMarginAlignment:true,LastLineAdjustment:1003001003});
 f.Run.prototype.GetReviewType=()=>0;
 f.Run.prototype.HavePrChange=()=>false;
 f.p.Content=[new f.Run('aa bb cc'),f.end];
 return f;
}

test('editing a plain composed paragraph with stable bounds only redraws its page', { skip },()=>{
 assert.deepEqual(recalculateLocal(composedFixture()),{pages:[7],modes:[false]},
  'the paragraph must rebuild its native glyph state before accepting the local redraw');
});

test('a composed paragraph that changes its bounds requires forward reflow', { skip },()=>{
 assert.deepEqual(recalculateLocal(composedFixture(),{sameBounds:false}),{pages:[],modes:[false]});
});

test('a bounded last-line search completes locally before native fast acceptance', { skip },()=>{
 assert.deepEqual(recalculateLocal(composedFixture(),{retry:true}),{pages:[7],modes:[false,false]});
 assert.deepEqual(recalculateLocal(composedFixture(),{retry:true,editedLines:2}),{pages:[],modes:[false,false]});
});

test('inline notes in composed paragraphs retain the document recalculation path', { skip },()=>{
 const f=composedFixture();
 f.p.Content[0].Content.push(new f.Endnote());
 assert.deepEqual(recalculateLocal(f),{pages:[],modes:[]});
});

test('a last-line adjustment alone reflows after a line-count change with equal page bounds', { skip },()=>{
 const f=composedFixture();
 f.pr.ParagraphComposer=f.pr.OpticalMarginAlignment=false;
 assert.deepEqual(recalculateLocal(f,{editedLines:2}),{pages:[],modes:[false]},
  'page-bottom clipping can leave bounds unchanged while downstream line numbers need recomputing');
});

function wrappedFixture(inline = true) {
 const f=composedFixture();
 f.doc.DrawingObjects.drawingObjects.push({Use_TextWrap:()=>true});
 f.p.Content[0].Content.push({Type:22,Is_Inline:()=>inline});
 return f;
}

test('last-line native trials stay local beside an external wrap with an inline drawing', { skip },()=>{
 const f=wrappedFixture();
 assert.equal(f.api.active(f.p),false,'variable widths must still exclude paragraph composition');
 assert.deepEqual(recalculateLocal(f,{retry:true}),{pages:[7],modes:[false,false]});
 assert.equal(f.api.active(f.p),false);
});

test('local last-line trials retain native bounds and line-count fallback beside a wrap', { skip },()=>{
 assert.deepEqual(recalculateLocal(wrappedFixture(),{retry:true,sameBounds:false}),{pages:[],modes:[false,false]});
 assert.deepEqual(recalculateLocal(wrappedFixture(),{retry:true,editedLines:2}),{pages:[],modes:[false,false]});
});

test('owned floating drawings and notes still require document recalculation', { skip },()=>{
 assert.deepEqual(recalculateLocal(wrappedFixture(false)),{pages:[],modes:[]});
 const f=wrappedFixture();f.p.Content[0].Content.push(new f.Endnote());
 assert.deepEqual(recalculateLocal(f),{pages:[],modes:[]});
});
