import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function fixture() {
 const cx={AscWord:{},AscCommon:{align_Left:0,align_Justify:3},AscBidi:{FLAG:{RTL:2}},para_Text:1,para_Space:2,para_End:4};cx.window=cx;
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

test('composed paragraphs use full native recalculation instead of accepting a fast snapshot',()=>{
 const source=fs.readFileSync('validation/sources/sdkjs/word/Editor/Paragraph_Recalculate.js','utf8');
 const start=source.indexOf('Paragraph.prototype.Recalculate_FastWholeParagraph = function');
 const end=source.indexOf('\nParagraph.prototype.',start+1);
 let calls=0;
 const context={AscWord:{ParagraphComposer:{active:()=>true}},recalcresult_NextElement:1,paralineinfo_BreakPage:2,paralineinfo_BreakRealPage:4};
 const fn=vm.runInNewContext('function Paragraph(){};'+source.slice(start,end)+';Paragraph.prototype.Recalculate_FastWholeParagraph',context);
 const p={Pages:[{Bounds:{Compare:()=>true}}],Parent:{IsHdrFtr:()=>false,Check_AutoFit:()=>false},IsTableCellContent:()=>false,Lines:[{Info:0}],Is_Inline:()=>true,SetIsRecalculated(){},GetEndInfo:()=>({Copy:()=>({}),IsEqual:()=>true}),Recalculate_Page(){calls++;return 1;},GetAbsolutePage:()=>0};
 assert.deepEqual(Array.from(fn.call(p)),[],'the native caller must continue through its full paragraph path');
 assert.equal(calls,0,'the fast pass must not leave speculative glyph state behind');
});
