import test from 'node:test';
import assert from 'node:assert/strict';
import { renderNativePreview } from '../extensions/style-editor/ui/src/native-preview.js';

test('a deep native hierarchy fits both viewport axes without changing its indents or type size', () => {
  const drawn = [], geometry = [], layouts = [];
  const text = { FontSize:16, Copy() { return this; }, ReplaceThemeFonts() {}, Document_Get_AllFontNames() {} };
  const compiled = index => ({ TextPr:text, ParaPr:{ Ind:{Left:index*100,Right:0,FirstLine:-12}, Spacing:{} } });
  class Content {
    constructor() { this.Content=[]; }
    Internal_Content_Add(index, paragraph) { this.Content.splice(index,0,paragraph); }
    Reset(left,top,right) { layouts.push({left,top,right}); this.top=top; }
    Recalculate_Page() { this.Content.forEach((p,i)=>p.Pages=[{StartLine:0,EndLine:0,Bounds:{Top:this.top+i*80,Bottom:this.top+(i+1)*80}}]); }
    GetSummaryHeight() { return this.Content.length*80; }
    Draw(page,graphics) { this.Content.forEach(p=>drawn.push({ind:p.Get_CompiledPr().ParaPr.Ind.Left,size:p.Get_CompiledPr().TextPr.FontSize,graphics})); }
  }
  class Paragraph {
    constructor() { this.Pr={Spacing:{}}; this.Content=[]; }
    Style_Add(id) { this.index=Number(id); this.Numbering={WidthVisible:150}; }
    Recalc_CompileParaPr() {}
    Add_ToContent(index,run) { this.Content.splice(index,0,run); }
    Get_CompiledPr2() { return compiled(this.index); }
    Get_CompiledPr() { return compiled(this.index); }
    GetNumPr() { return this.Pr.NumPr; }
    GetNumberingTextPr() { return text; }
    GetNumberingText() { return this.index+'.'; }
    RecalculateMinMaxContentWidth() { return {Max:this.index*100+130}; }
    GetAbsolutePage() { return 0; }
  }
  class Run { constructor() {this.Pr={};} AddText() {} Get_CompiledPr() {return text;} }
  const live={ StartNoHistoryMode() {}, EndNoHistoryMode() {}, Layout:{}, GetDrawingDocument:()=>({}), DrawingObjects:{}, HdrFtr:{} };
  const owner=Object.create(live); owner.Get_Theme=()=>({themeElements:{fontScheme:{}}});
  const host={ Asc:{editor:{getLogicDocument:()=>live}}, AscCommon:{
    AscBrowser:{retinaPixelRatio:2}, g_dKoef_pix_to_mm:1,
    CollaborativeEditing:{StopTrackingPositions(){},StartTrackingPositions(){}},
    g_font_loader:{CheckFontsNeedLoading:()=>false},
    CGraphics:class {init(context,pixelWidth,pixelHeight,mmWidth,mmHeight){geometry.push({pixelWidth,pixelHeight,mmWidth,mmHeight});} transform(){}},
  }, AscWord:{Paragraph,ParaRun:Run,ParagraphStatePool:{},ParagraphTextShaper:{},CNumberingCollection:class{},CDocumentSpellChecker:class{},NumPr:class{constructor(id,level){this.NumId=id;this.Lvl=level;}}},
  AscCommonWord:{CHeaderFooter:class{constructor(){this.Content=new Content();}}},
  AscFonts:{FontPickerByCharacter:{checkTextLight(){},extendFonts(){}},CFont:class{},g_fontApplication:{GetFontInfoName:v=>v}}, };
  const canvas={style:{},getContext:()=>({fillRect(){}})};
  const result=renderNativePreview(host,canvas,{owner,styles:{},numbering:{},independentRows:true,fitToViewport:true,width:328,pagePixels:440,marginPixels:24,
    rowGroups:[Array.from({length:9},(_,index)=>({styleId:String(index),text:'Nível '+index,level:index,numPr:{id:'list',level:index}}))],
    rows:Array.from({length:9},(_,index)=>({text:'Nível '+index,level:index}))});
  assert.equal(canvas.width,656); assert.equal(canvas.height,880);
  assert.equal(canvas.style.width,'328px'); assert.equal(canvas.style.height,'440px');
  assert.ok(result.zoom<1); assert.equal(drawn.length,9);
  assert.deepEqual(drawn.map(row=>row.ind),Array.from({length:9},(_,i)=>i*100));
  assert.ok(drawn.every(row=>row.size===16));
  const transform=geometry[0];
  assert.ok(Math.abs(transform.pixelWidth/transform.mmWidth-transform.pixelHeight/transform.mmHeight)<1e-10);
  assert.ok(layouts[0].right>800);
  assert.ok(layouts[1].right>=layouts[0].right+150);
  assert.ok(result.paragraphs[8].bounds.Bottom/result.mmPerPixel<=440);
  assert.equal(result.paragraphs[8].level,8);
});
