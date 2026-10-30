import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
for(const capacity of [10,7])test('native run consumes selected and unselected hyphen opportunities at capacity '+capacity,()=>{
const cx={AscWord:{},AscCommon:{align_Left:0,align_Justify:3,c_oVariantTypes:{vtLpwstr:31}},AscBidi:{FLAG:{RTL:2}},console};cx.window=cx;
const src=fs.readFileSync("validation/sources/sdkjs/word/Editor/Run.js","utf8");
for(const name of new Set(src.match(/\bpara_[A-Za-z_]+\b/g)))cx[name]=Object.keys(cx).length+100;
cx.MEASUREMENT_MAX_MM_VALUE=10000;
vm.runInNewContext(fs.readFileSync("extensions/paragraph-composer/engine.js","utf8"),cx);
const api=cx.AscWord.ParagraphComposer;
class Pos{constructor(a=[]){this.Data=a;}Add(i){this.Data.push(i);}Get(i){return this.Data[i];}Set(p){this.Data=p.Data.slice();}Copy(){return new Pos(this.Data.slice());}Update(v,i){this.Data[i]=v;}IsEqual(p){return JSON.stringify(this.Data)===JSON.stringify(p.Data);}}
cx.AscWord.CParagraphContentPos=Pos;
class Run {constructor(){this.Content=[];this.StartLine=0;this.StartRange=0;this.RecalcInfo={};}IsMathRun(){return false;}Get_CompiledPr(){return {RFonts:{Hint:0}};}Recalculate_MeasureContent(){}protected_AddRange(){return 0;}protected_FillRange(l,r,a,b){this.lastEnd=b;}protected_GetRangeEndPos(){return this.lastEnd;}}
cx.ParaRun=Run;cx.AscWord.ParaRun=Run;
let st=src.indexOf("ParaRun.prototype.Recalculate_Range = function("),en=src.indexOf("\nParaRun.prototype.",st+1);vm.runInNewContext(src.slice(st,en),cx);
const run=new Run();
for(let i=0;i<10;i++)run.Content.push({Type:cx.para_Text,GetWidth:()=>1,getBidiType:()=>0,ResetTemporaryGrapheme(){},ResetTemporaryHyphenAfter(){},IsSpaceAfter:()=>false,IsSpaceBefore:()=>false,CanBeAtEndOfLine:()=>true,CanBeAtBeginOfLine:()=>true,isHyphenAfter:()=>[3,7].includes(i),IsLigatureContinue:()=>false,IsLigature:()=>false,IsText:()=>true,CanAddNumbering:()=>false,SetTemporaryHyphenAfter(value){this.temporaryHyphen=value;}});
run.Content.push({Type:cx.para_End,CanAddNumbering:()=>false});
const doc={CustomProperties:{getAllProperties:()=>[{asc_getName:()=>"ParagraphComposer",asc_getValue:()=>JSON.stringify({version:1,enabled:true})}]},DrawingObjects:{drawingObjects:[]}};
const pr={Jc:0,Ind:{Left:0,Right:0,FirstLine:0}};
const p={Parent:doc,Content:[run],GetLogicDocument:()=>doc,GetTopDocumentContent:()=>doc,IsTableCellContent:()=>false,Is_Inline:()=>true,Get_SectionPr:()=>undefined,Get_SectPr:()=>({GetColumnCount:()=>1,GetGutter:()=>0}),ShapeTextInRange(){},Get_CompiledPr2:()=>({ParaPr:pr}),GetContentWidthInRange(){assert.fail('Native overrun before the selected planned hyphen');},IsUseXLimit:()=>true,IsSingleRangeOnLine:()=>true};run.Paragraph=p;
const wrap={Paragraph:p,XStart:0,XLimit:capacity,XEnd:capacity,X:0,XRange:0,Line:0,Range:0,RangesCount:0,autoHyphenation:true,autoHyphenLimit:0,hyphenationZone:0,isAutoHyphenation:()=>true,getAutoHyphenWidth:item=>item?.isHyphenAfter()?3:0,
MoveToLBP:false,NewRange:false,End:false,Word:false,StartWord:false,FirstItemOnLine:true,EmptyLine:true,TextOnLine:false,SpaceLen:0,WordLen:0,RunRecalcInfoLast:null,LineBreakPos:new Pos(),CurPos:new Pos([0]),ComplexFields:{isHiddenComplexFieldPart:()=>false,isHiddenFieldContent:()=>false},
CheckUpdateLBP(i){this.Set_LineBreakPos(i,true);},Set_LineBreakPos(i,first){this.LineBreakPos=this.CurPos.Copy();this.LineBreakPos.Add(i);this.LineBreakFirst=first;},IsFastRecalculate:()=>false,IsNeedShapeFirstWord:()=>false,canPlaceAutoHyphenAfter:item=>item.isHyphenAfter(),checkHyphenationZone:()=>true,isFitOnLine:(x,w)=>x+w<=capacity,checkLastAutoHyphen(){},onEndRecalculateLineRange(){},ResetLastAutoHyphen(){}};
run.private_RecalculateLastTab=(tab,x)=>x;
api.beginRange(p,wrap,pr);assert.equal(wrap.ComposerLine.line.to,capacity===10?10:4);
run.Recalculate_Range(wrap,pr,1);
assert.equal(wrap.End,capacity===10,'native greedy hyphen must not preempt the planned endpoint');
assert.equal(api.endRange(p,wrap),true);if(capacity===7)assert.equal(run.Content[3].temporaryHyphen,true);

});
