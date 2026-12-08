import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Paragraph/draw/content-draw-state.js');
describe('numbering-position', { skip }, async () => {
const source=readFileSync('validation/sources/sdkjs/word/Editor/Paragraph/draw/content-draw-state.js','utf8');
function draw(position,vertical=0,jc=0,rtl=false){
 const calls=[],lines=[],pt=25.4/72,pr={FontSize:12,Position:position,VertAlign:vertical,Color:{Auto:false,r:0,g:0,b:0},Strikeout:true,Underline:true};
 const cx={ParagraphContentDrawState:function(){},AscCommon:{vertalign_Baseline:0,vertalign_SubScript:1,vertalign_SuperScript:2,vaKSub:-.2,vaKSuper:.35},Asc:{c_oAscNumberingSuff:{None:0,Tab:1}},g_dKoef_pt_to_mm:pt,para_Numbering:1,para_PresentationNumbering:2,reviewtype_Common:0,align_Left:0,align_Center:1,align_Right:2,editor:{ShowParaMarks:false},CDocumentColor:class{constructor(r,g,b){Object.assign(this,{r,g,b});}}};
 const a=source.indexOf('ParagraphContentDrawState.prototype.handleNumbering ='),b=source.indexOf('ParagraphContentDrawState.prototype.calculateY =',a);assert.ok(a>=0&&b>a);vm.runInNewContext(source.slice(a,b),cx);
 const numPr={NumId:'n',Lvl:0,IsValid:()=>true};const manager={GetNum:()=>({GetLvl:()=>({GetSuff:()=>0,GetJc:()=>jc,IsLegacy:()=>false})})};
 const para={Parent:{GetNumbering:()=>manager,IsEmptyParagraphAfterTableInTableCell:()=>false},Numbering:{Type:1,getNumWidth:()=>8,getSuffWidth:()=>0,getVisibleWidth:()=>8,havePrevNumbering:()=>false,Draw(x,y){calls.push({x,y});}},GetReviewType:()=>0,GetReviewColor:()=>null,HavePrChange:()=>false,GetPrChangeNumPr:()=>null,Get_SectionPr:()=>null,IsEmpty:()=>false,GetIndex:()=>0,GetNumberingTextPr:()=>pr,Lines:[{Metrics:{TextDescent:2}}]};
 const s=new cx.ParagraphContentDrawState();Object.assign(s,{X:20,Y:10,Line:0,Page:0,Paragraph:para,Graphics:{b_color1(){},p_color(){},drawHorLine(rule,y,x0,x1,width){lines.push({y,x0,x1,width});}},drawState:{getBgColor:()=>undefined,getParagraphCompiledPr:()=>({ParaPr:{Bidi:rtl,NumPr:numPr}})}});s.handleNumbering();return {calls,lines,x:s.X,pt};
}
test('marker position moves native paint, underline and strike together for positive/negative/reset and super/subscript',()=>{
 for(const vertical of [0,1,2])for(const jc of [0,1,2])for(const rtl of [false,true]){
  const zero=draw(0,vertical,jc,rtl);assert.equal(zero.calls.length,1);assert.equal(zero.lines.length,2);
  for(const position of [-3,2,0]){
   const next=draw(position,vertical,jc,rtl);assert.equal(next.calls[0].x,zero.calls[0].x);assert.equal(next.x,zero.x);
   assert.ok(Math.abs(next.calls[0].y-zero.calls[0].y+position)<1e-9,'positive position raises the marker in mm');
   next.lines.forEach((line,i)=>assert.ok(Math.abs(line.y-zero.lines[i].y+position)<1e-9,'decoration must follow the marker baseline'));
  }
 }
});

});
