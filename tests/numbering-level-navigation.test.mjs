import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('../extensions/style-editor/ui/src/ListEditor.jsx',import.meta.url),'utf8');
const handler=source.match(/onKeyDown=\{event=>\{([\s\S]*?)\}\}>/)[1];
function navigate(kind,index,key) {
  let selected,focused,prevented=false;
  const levels=kind==='hierarchy'?Array.from({length:9},(_,i)=>i):[index];
  const buttons=levels.map(level=>({focus(){focused=level;}}));
  vm.runInNewContext('(event=>{'+handler+'})(event)',{
    kind,index,selectLevel(next){selected=next;return true;},
    event:{key,preventDefault(){prevented=true;},currentTarget:{querySelectorAll(){return buttons;}}},
  });
  return {selected,focused,prevented};
}
test('a simple list stays on its visible third or ninth level for all rail navigation keys',()=>{
  for(const index of [2,8])for(const key of ['ArrowUp','ArrowDown','Home','End']){
    assert.deepEqual(navigate('simple',index,key),{selected:index,focused:index,prevented:true},'level'+(index+1)+' '+key);
  }
});
test('hierarchy rail keys navigate and focus the actual visible level, including wraparound',()=>{
  for(const [index,key,next] of [[2,'ArrowUp',1],[2,'ArrowDown',3],[2,'Home',0],[2,'End',8],[0,'ArrowUp',8],[8,'ArrowDown',0]]){
    assert.deepEqual(navigate('hierarchy',index,key),{selected:next,focused:next,prevented:true});
  }
});
test('rail navigation ignores unrelated keys',()=>{
  assert.deepEqual(navigate('simple',2,'Tab'),{selected:undefined,focused:undefined,prevented:false});
});
