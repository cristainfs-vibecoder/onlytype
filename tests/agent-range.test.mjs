import test from 'node:test';
import assert from 'node:assert/strict';
const { nativeOffsets } = await import('../shared/agent-range.mjs').catch(()=>({}));

test('text offsets account for native run boundaries without counting them as characters',()=>{
  assert.equal(typeof nativeOffsets,'function');
  const paragraph={type:'paragraph',content:[{type:'run',content:['Texto ']},{type:'run',content:['sob'],reviewType:'add'},{type:'run',content:['para revisão.']},{type:'endRun',content:[]}]};
  assert.deepEqual(nativeOffsets(paragraph,9,13),{start:11,end:15});
  assert.deepEqual(nativeOffsets(paragraph,6,9),{start:7,end:10});
  assert.deepEqual(nativeOffsets(paragraph,6,6),{start:7,end:7});
});

test('Unicode offsets and empty native runs keep the requested textual range',()=>{
  assert.equal(typeof nativeOffsets,'function');
  const paragraph={type:'paragraph',content:[{type:'run',content:[]},{type:'run',content:['A🌳']},{type:'run',content:['B']},{type:'endRun',content:[]}]};
  assert.deepEqual(nativeOffsets(paragraph,1,3),{start:2,end:3});
  assert.deepEqual(nativeOffsets(paragraph,3,4),{start:4,end:5});
  assert.throws(()=>nativeOffsets(paragraph,2,3));
});
