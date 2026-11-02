import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const box={module:{exports:{}},performance};
vm.runInNewContext(fs.readFileSync('tests/fixtures/optical/legacy/river-spaces.js','utf8'),box);
const river=box.module.exports;
// The missing optical refiner is the expected first failure.
vm.runInNewContext(fs.readFileSync('tests/fixtures/optical/legacy/optical-spaces.js','utf8'),box);
const api=box.module.exports,Q=16384;
function input(equal=false){return [{line:0,page:0,x:25,y:30,em:4,last:false,items:[
 {text:'a',q:10*Q,natural:10,inkLeft:0,inkRight:equal?10:9.8},
 {text:' ',space:true,mutable:true,q:Math.round(1.5*Q),natural:1},
 {text:'b',q:10*Q,natural:10,inkLeft:equal?0:.1,inkRight:10},
 {text:' ',space:true,mutable:true,q:Math.round(1.5*Q),natural:1},
 {text:'c',q:10*Q,natural:10,inkLeft:0,inkRight:10}
 ]}];}
test('optical spacing improves unequal ink gaps in a paragraph without any river',()=>{
 const rows=input(),res=api.optimize(rows,'optica',river);
 assert.equal(res.before.score,0);assert.ok(res.accepted);assert.ok(res.opticalAfter.inkVariance<res.opticalBefore.inkVariance);
 assert.ok(rows[0].items[1].delta<0);assert.ok(rows[0].items[3].delta>0);
});
test('already uniform ink gaps retain native spacing',()=>{
 const rows=input(true),res=api.optimize(rows,'optica',river);assert.equal(res.accepted,false);assert.ok(rows[0].items.every(t=>!t.delta));
});
test('all optical modes preserve natural widths, text, integer sums, final lines and conservative caps',()=>{
 for(const mode of ['optica','combinada']){const rows=Array.from({length:5},(_,i)=>({...input()[0],y:30+i*5,line:i,last:i===4,items:structuredClone(input()[0].items)})),before=structuredClone(rows);
 const result=api.optimize(rows,mode,river);assert.ok(result.accepted);
 for(let i=0;i<rows.length;i++){let shift=0;for(let j=0;j<rows[i].items.length;j++){const t=rows[i].items[j];assert.equal(t.q,before[i].items[j].q);assert.equal(t.natural,before[i].items[j].natural);assert.equal(t.text,before[i].items[j].text);shift+=t.delta||0;assert.ok(Number.isInteger(t.delta||0));assert.ok(Math.abs(shift)<=.05*4*Q);if(t.delta){assert.ok(t.space&&t.mutable);assert.ok(Math.abs(t.delta)<=Math.floor(.1*t.natural*Q));}}assert.equal(shift,0);}assert.ok(rows.at(-1).items.every(t=>!t.delta));
 }
});
test('missing native ink metrics and unsupported lengths fall back without invented contours',()=>{
 const rows=input();delete rows[0].items[0].inkRight;assert.equal(api.optimize(rows,'optica',river).accepted,false);
 assert.equal(api.optimize(Array.from({length:129},()=>input()[0]),'combinada',river).accepted,false);
});
test('optical refinement is deterministic and rejects an impossible uniform-only adjustment',()=>{
 const a=input(),b=input();api.optimize(a,'optica',river);api.optimize(input(),'combinada',river);api.optimize(b,'optica',river);assert.deepEqual(a,b);
 const one=input();one[0].items=one[0].items.slice(0,3);assert.equal(api.optimize(one,'optica',river).accepted,false);
});
test('native compressed spaces and a page boundary remain safe',()=>{
 const rows=input();for(const t of rows[0].items)if(t.space)t.q=Math.round(.9*Q);
 assert.equal(api.optimize(rows,'optica',river).accepted,false);
 const page=input();page.push({...input()[0],line:1,page:1,y:5,items:structuredClone(input()[0].items)});
 const v=api.optimize(page,'combinada',river);assert.equal(v.before.score,0);assert.ok(v.accepted);assert.ok(v.opticalAfter.score<v.opticalBefore.score);
});

import {opticalReferenceRows} from './fixtures/optical/reference-input.mjs';
test('combined optimization retains every frozen 011c862 integer decision and cost',()=>{
 for(const reference of JSON.parse(fs.readFileSync('tests/fixtures/optical/combined-reference.json','utf8'))){
  const rows=opticalReferenceRows(reference.seed),r=api.optimize(rows,'combinada',river),deltas=[];
  rows.forEach((row,ri)=>row.items.forEach((t,ti)=>{if(t.delta)deltas.push([ri,ti,t.delta]);}));
  assert.equal(r.accepted,reference.accepted,'acceptance '+reference.seed);assert.deepEqual(deltas,reference.deltas,'deltas '+reference.seed);
  assert.equal(r.after.score,reference.score,'river cost '+reference.seed);
  assert.deepEqual(JSON.parse(JSON.stringify(r.opticalAfter||null)),reference.optical,'optical cost '+reference.seed);
 }
});
test('accepted combined refinement analyzes the full corridor geometry only before and after',()=>{
 let calls=0;const measured={...river,analyze(rows){calls++;return river.analyze(rows);}},rows=opticalReferenceRows(1);
 const r=api.optimize(rows,'combinada',measured);assert.ok(r.accepted);assert.equal(calls,2,'unchanged diagnostics must reuse the already computed full analysis');
});
test('score-only speculative refinement preserves every frozen delta and quality without materializing corridor reports',()=>{
 for(const reference of JSON.parse(fs.readFileSync('tests/fixtures/optical/combined-reference.json','utf8'))){
  const rows=opticalReferenceRows(reference.seed);assert.equal(typeof river.score,'function');
  assert.equal(river.score(rows),river.analyze(rows).score);
  let reports=0;const measured={...river,analyze(rows){reports++;return river.analyze(rows);}};
  const r=api.optimize(rows,'combinada',measured,true),deltas=[];
  rows.forEach((row,ri)=>row.items.forEach((t,ti)=>{if(t.delta)deltas.push([ri,ti,t.delta]);}));
  assert.equal(reports,0);assert.equal(r.accepted,reference.accepted);assert.deepEqual(deltas,reference.deltas);
  assert.equal(r.after.score,reference.score);assert.deepEqual(JSON.parse(JSON.stringify(r.opticalAfter||null)),reference.optical);
 }
});
