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
