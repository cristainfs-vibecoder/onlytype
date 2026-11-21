import test from 'node:test';
import assert from 'node:assert/strict';
const model=()=>import('../extensions/style-editor/ui/src/table-properties.js');
test('table presets derive from effective width and preserve unrelated widths',async()=>{
 const {tableLayoutPreset,tableLayoutChanges}=await model();
 assert.equal(tableLayoutPreset({tableWidth:{type:3,value:100},tableLayout:1}),'page');
 assert.equal(tableLayoutPreset({tableWidth:{type:3,value:100},tableLayout:0}),'fixed');
 assert.deepEqual(tableLayoutChanges('page',{}),{tableWidth:{type:'percent',value:100},tableLayout:'autofit'});
 assert.deepEqual(tableLayoutChanges('content',{tableWidth:{type:3,value:100}}),{tableWidth:null,tableLayout:'autofit'});
 assert.deepEqual(tableLayoutChanges('content',{tableWidth:{type:1,value:50}}),{tableLayout:'autofit'});
 assert.deepEqual(tableLayoutChanges('fixed',{}),{tableLayout:'fixed'});
});
test('conditional row controls remain bounded to the native row areas',async()=>{
 const {rowAreas}=await model();
 assert.deepEqual(rowAreas,['wholeTable','firstRow','lastRow','bandedRow','bandedRowEven']);
});
test('DOCX hazardous off choices are disabled from inherited declarations only',async()=>{
 const {tableOffBlocked}=await model();
 for(const [key,value] of Object.entries({background:{none:false},tableBackground:{none:false},tableHeader:true,rowHeight:{rule:0,value:5},tableSpacing:0,rowSpacing:2}))assert.equal(tableOffBlocked(key,{[key]:value}),true,key);
 for(const [key,value] of Object.entries({background:{none:true},tableHeader:false,rowHeight:{rule:1,value:0},tableSpacing:null,rowSpacing:undefined}))assert.equal(tableOffBlocked(key,{[key]:value}),false,key);
});

test('PR39 content preset overrides inherited page width including a revealed base width',async()=>{
 const {tableLayoutChanges}=await model();
 const page={tableWidth:{type:3,value:100},tableLayout:1};
 for(const own of [{},page]) assert.deepEqual(tableLayoutChanges('content',own,page,page),{tableLayout:'autofit',tableWidth:{type:'auto',value:0}});
});
test('PR39 inherited cell margins disable the DOCX-lossy default choice',async()=>{
 const {tableOffBlocked}=await model();assert.equal(tableOffBlocked('cellMargins',{cellMargins:{Left:{type:1,value:4}}}),true);assert.equal(tableOffBlocked('cellMargins',{cellMargins:null}),false);
});
test('PR39 band highlights use effective sizes and native header and first-column offsets',async()=>{
 const {tableAreaContains}=await model();
 const bands={rowBandSize:2,colBandSize:2,firstRow:true,firstColumn:true};
 assert.equal(tableAreaContains('bandedRow',2,1,bands),true);assert.equal(tableAreaContains('bandedRowEven',3,1,bands),true);
 assert.equal(tableAreaContains('bandedColumn',2,1,bands),true);assert.equal(tableAreaContains('bandedColumnEven',2,2,bands),false);
 assert.equal(tableAreaContains('bandedRow',0,1,{...bands,firstRow:false}),true);
 assert.equal(tableAreaContains('bandedColumn',2,0,{...bands,firstColumn:false}),true);
});

test('preview band context reads compiled sizes and only offsets a declared first column',async()=>{
 const {nativeTablePreviewBands}=await import('../extensions/style-editor/ui/src/native-table-preview.js');
 let empty=true;const first=Object.fromEntries(['TableCellPr','ParaPr','TextPr'].map(key=>[key,{Is_Empty:()=>empty}]));
 const table={Get_CompiledPr:()=>({TablePr:{TableStyleRowBandSize:2,TableStyleColBandSize:3}}),Get_TableLook:()=>({IsFirstRow:()=>true,IsFirstCol:()=>true}),Get_TableStyle:()=>'derived',Get_Styles:()=>({Get:()=>({Get_Type:()=>3,TableFirstCol:first})})};
 assert.deepEqual(nativeTablePreviewBands(table),{rowBandSize:2,colBandSize:3,firstRow:true,firstColumn:false});
 empty=false;assert.equal(nativeTablePreviewBands(table).firstColumn,true);
});

test('new preview tables use gallery style application so page widths can be inherited',async()=>{
 const {createNativePreviewTable}=await import('../extensions/style-editor/ui/src/native-table-preview.js');let styleArgs;
 class Table {
  constructor(){this.Content=Array.from({length:6},()=>({Content:Array.from({length:3},()=>({Content:{Content:[{Add_ToContent(){}}]}}))}));}
  Set_TableStyle(...args){styleArgs=args;} Set_TableLook(){}
 }
 const host={AscWord:{Table,ParaRun:class{AddText(){}},Paragraph:class{}},AscCommon:{CTableLook:class{}}};
 createNativePreviewTable(host,{GetDrawingDocument(){},Internal_Content_Add(){}},'page',120);
 assert.equal(styleArgs[0],'page');assert.notEqual(styleArgs[1],true);
});
