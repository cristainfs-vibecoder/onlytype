import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultListLevels } from '../extensions/style-editor/ui/src/numbering-model.js';
import { previewCounter } from '../extensions/style-editor/ui/src/preview-counter.js';
test('new lists prepare nine native levels without creating document state',()=>{
 const levels=defaultListLevels('hierarchy');assert.equal(levels.length,9);assert.equal(levels[2].listText,'%1.%2.%3.');
 assert.equal(defaultListLevels('numbered')[2].listText,'%3.');assert.equal(defaultListLevels('bullet')[0].listText,'•');
});
test('preview handles native leading-zero and none formats',()=>{
 assert.equal(previewCounter(3,'decimalZero'),'03');assert.equal(previewCounter(3,'none'),'');
});

test('selecting a shared list chooses the first level free for the current style',async()=>{
 const { availableListLevel }=await import('../extensions/style-editor/ui/src/numbering-model.js');
 const list={bindings:[{level:0,name:'Título'},{level:2,name:'Outro'}]};
 assert.equal(availableListLevel(list,'Corpo'),1);
 assert.equal(availableListLevel(list,'Título'),0);
 assert.equal(availableListLevel({bindings:Array.from({length:9},(_,level)=>({level,name:'Outro'}))},'Corpo'),-1);
});
