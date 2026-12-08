import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Run.js',
  'validation/sources/sdkjs/word/Editor/Paragraph/recalc/wrap-recalc-state.js');
describe('paragraph-composer-native-run', { skip }, async () => {

for(const [capacity,optical,compose,margin,ink] of [[10,false,true],[7,false,true],[9.8,true,true],[9.8,true,false],[9.8,true,true,false],[9.8,true,true,true,true],[6.845,true,true,true,'tracking'],[6.845,true,false,true,'tracking'],[8.95,false,true,true,'condense'],[8.9,false,true,true,'condense'],[8.77,true,true,true,'condense'],[11.95,false,true,true,'condense-hyphen'],[11.87,false,true,true,'condense-hyphen'],[8.91,false,true,true,'condense'],[5.985,false,true,true,'condense-short']])test('native run consumes legal planned endpoints at capacity '+capacity+' optical '+optical+' composer '+compose+' margin '+margin+' ink '+ink,()=>{
const contract=typeof ink==='string'&&ink.startsWith('condense');
const cx={AscWord:{},AscCommon:{CTextMeasurer:class{Init(){}},align_Left:0,align_Justify:3,c_oVariantTypes:{vtLpwstr:31}},AscBidi:{FLAG:{RTL:2}},console};cx.window=cx;
cx.AscCommon.g_oTextMeasurer={m_oLastFont:{SetUpName:'Original',SetUpSize:11,SetUpStyle:0,SetUpDpi:72},SetFontInternal(){},GetGraphemeByUnicode:()=>45};
cx.AscFonts={GetGraphemeCodePoints:g=>[g],GetGraphemeWidth:()=>1/12,GetGraphemeBBox:(g,size,dpi)=>({minX:.2*size/12*dpi/25.4,maxX:(ink==='tracking'?.9:ink?1.2:.8)*size/12*dpi/25.4})};
const src=fs.readFileSync("validation/sources/sdkjs/word/Editor/Run.js","utf8");
for(const name of new Set(src.match(/\bpara_[A-Za-z_]+\b/g)))cx[name]=Object.keys(cx).length+100;
cx.MEASUREMENT_MAX_MM_VALUE=10000;
vm.runInNewContext(fs.readFileSync("extensions/paragraph-composer/engine.js","utf8"),cx);
const api=cx.AscWord.ParagraphComposer;
class Pos{constructor(a=[]){this.Data=a;}Add(i){this.Data.push(i);}Get(i){return this.Data[i];}Set(p){this.Data=p.Data.slice();}Copy(){return new Pos(this.Data.slice());}Update(v,i){this.Data[i]=v;}IsEqual(p){return JSON.stringify(this.Data)===JSON.stringify(p.Data);}}
cx.AscWord.CParagraphContentPos=Pos;
class Run {constructor(){this.Content=[];this.StartLine=0;this.StartRange=0;this.RecalcInfo={};}IsMathRun(){return false;}Get_CompiledPr(){return {RFonts:{Hint:0},GetFontInfo:()=>({Name:'Fixture',Style:0})};}Recalculate_MeasureContent(){}protected_AddRange(){return 0;}protected_FillRange(l,r,a,b){this.lastEnd=b;}protected_GetRangeEndPos(){return this.lastEnd;}}
cx.ParaRun=Run;cx.AscWord.ParaRun=Run;
let st=src.indexOf("ParaRun.prototype.Recalculate_Range = function("),en=src.indexOf("\nParaRun.prototype.",st+1);vm.runInNewContext(src.slice(st,en),cx);
const run=new Run();
for(let i=0;i<10;i++)run.Content.push({Type:cx.para_Text,GetWidth:()=>ink==='tracking'?.8:1,GetCodePoint:()=>ink?0x201c:65,GetGrapheme:()=>ink?0x201c:65,Flags:(12*64)<<16,getBidiType:()=>0,ResetTemporaryGrapheme(){},ResetTemporaryHyphenAfter(){},IsSpaceAfter:()=>false,IsSpaceBefore:()=>false,CanBeAtEndOfLine:()=>true,CanBeAtBeginOfLine:()=>true,isHyphenAfter:()=>[3,7].includes(i),IsLigatureContinue:()=>false,IsLigature:()=>false,IsText:()=>true,CanAddNumbering:()=>false,SetTemporaryHyphenAfter(value){this.temporaryHyphen=value;}});
if(contract){
 const base=run.Content[0];run.Content=Array.from(ink==='condense-hyphen'?'aaaa bbbbbbbb cccc':ink==='condense-short'?'aaaa b cccc':'aaaa bbbb cccc',(c,i)=>({...base,Type:c===' '?cx.para_Space:cx.para_Text,Width:16384,WidthOrigin:16384,GetCodePoint:()=>c.codePointAt(0),GetGrapheme:()=>c.codePointAt(0),GetWidth(){return this.Width/16384;},IsText:()=>c!==' ',isHyphenAfter:()=>ink==='condense-hyphen'&&i===8,ResetCondensedWidth(){this.Width=this.WidthOrigin;},SetCondensedWidth(k){this.Width=this.WidthOrigin*k;}}));
 cx.AscWord.TEXTWIDTH_DIVIDER=16384;
}
run.Content.push({Type:cx.para_End,CanAddNumbering:()=>false});
const doc={CustomProperties:{getAllProperties:()=>[{asc_getName:()=>"ParagraphComposer",asc_getValue:()=>JSON.stringify({version:1,enabled:compose})},{asc_getName:()=>"OpticalMarginAlignment",asc_getValue:()=>JSON.stringify({version:1,enabled:optical})}]},DrawingObjects:{drawingObjects:[]}};
const pr={ParagraphComposer:compose,OpticalMarginAlignment:optical,Jc:0,Ind:{Left:0,Right:0,FirstLine:0}};
const p={Parent:doc,Content:[run],GetLogicDocument:()=>doc,GetTopDocumentContent:()=>doc,IsTableCellContent:()=>false,Is_Inline:()=>true,Get_SectionPr:()=>undefined,Get_SectPr:()=>({GetColumnCount:()=>1,GetGutter:()=>0,GetPageWidth:()=>ink?10+capacity+.5:margin===false?capacity:100}),ShapeTextInRange(){},Get_CompiledPr2:()=>({ParaPr:pr}),GetContentWidthInRange(){assert.fail('Native overrun before the selected planned hyphen');},IsUseXLimit:()=>true,IsSingleRangeOnLine:()=>true};run.Paragraph=p;
const wrap={Paragraph:p,XStart:0,XLimit:capacity,XEnd:capacity,X:0,XRange:0,Line:0,Range:0,RangesCount:0,autoHyphenation:true,autoHyphenLimit:0,hyphenationZone:0,isAutoHyphenation:()=>true,getAutoHyphenWidth:item=>item?.isHyphenAfter()?3:0,
MoveToLBP:false,NewRange:false,End:false,Word:false,StartWord:false,FirstItemOnLine:true,EmptyLine:true,TextOnLine:false,SpaceLen:0,WordLen:0,RunRecalcInfoLast:null,LineBreakPos:new Pos(),CurPos:new Pos([0]),ComplexFields:{isHiddenComplexFieldPart:()=>false,isHiddenFieldContent:()=>false},
CheckUpdateLBP(i){this.Set_LineBreakPos(i,true);},Set_LineBreakPos(i,first){this.LineBreakPos=this.CurPos.Copy();this.LineBreakPos.Add(i);this.LineBreakFirst=first;},IsFastRecalculate:()=>false,IsNeedShapeFirstWord:()=>false,canPlaceAutoHyphenAfter:item=>item.isHyphenAfter(),checkHyphenationZone:()=>true,isFitOnLine:(x,w)=>x+w<=capacity,checkLastAutoHyphen(){},onEndRecalculateLineRange(){},ResetLastAutoHyphen(){}};
run.private_RecalculateLastTab=(tab,x)=>x;
if(contract){
 pr.Jc=3;wrap.IsCondensedSpaces=()=>true;wrap.IsBalanceSingleByteDoubleByteWidth=()=>false;wrap.RangeSpaces=[];wrap.AddCondensedSpaceToRange=function(s){this.RangeSpaces.push(s);s.ResetCondensedWidth();};
 const native=fs.readFileSync('validation/sources/sdkjs/word/Editor/Paragraph/recalc/wrap-recalc-state.js','utf8'),a=native.indexOf('WrapRecalcState.prototype.tryCondenseSpaces = function'),b=native.indexOf('\n\t};',a)+5;
 wrap.tryCondenseSpaces=vm.runInNewContext('function WrapRecalcState(){};'+native.slice(a,b)+';WrapRecalcState.prototype.tryCondenseSpaces',cx);wrap.CondensedSpaces=true;
}
if(optical&&margin!==false){wrap.XStart=wrap.XRange=wrap.X=10;wrap.XLimit=wrap.XEnd=10+capacity;}
const canEnd=capacity!==7&&margin!==false&&ink!=='tracking'&&!contract;
api.beginRange(p,wrap,pr);assert.ok(wrap.ComposerLine,'either option must activate native line planning');assert.equal(wrap.ComposerLine.line.to,contract?(ink==='condense-hyphen'?9:capacity===8.95||capacity===8.91||optical?10:5):canEnd?10:4);
if(ink===true)assert.ok(wrap.ComposerLine.line.right<=.3+1e-9,'ink overshoot must fit in the physical page margin');
run.Recalculate_Range(wrap,pr,1);
assert.equal(wrap.End,canEnd,'native greedy hyphen must not preempt the planned endpoint');
assert.equal(api.endRange(p,wrap),true);if(!canEnd&&!contract)assert.equal(run.Content[3].temporaryHyphen,true);
if(contract&&(capacity===8.95||capacity===8.91||optical||ink==='condense-hyphen')){assert.ok(run.Content[4].GetWidth()<1,'the unchanged native policy applied the contraction');assert.equal(run.Content[4].WidthOrigin,16384,'natural space metrics are preserved');}
if(ink==='condense-hyphen')assert.equal(run.Content[8].temporaryHyphen,true,'the selected native hyphen is still drawn');
pr.ParagraphComposer=false;pr.OpticalMarginAlignment=false;api.beginRange(p,wrap,pr);
assert.equal(wrap.ComposerLine,null);const offEdges=api.opticalEdges(p,0,0);assert.equal(offEdges.left,0,'a disabled style must release prior left optical geometry');assert.equal(offEdges.right,0,'a disabled style must release prior right optical geometry');

});

});
