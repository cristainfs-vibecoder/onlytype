import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeParagraphProperties,compositionFixture} from './fixtures/style-composition-native.mjs';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/word/Editor/Styles/para-spacing.js');
describe('style-composition', { skip }, async () => {
const fields=['ParagraphComposer','OpticalMarginAlignment'];

test('native paragraph defaults are disabled and an unset style inherits each independent flag',()=>{
 const C=nativeParagraphProperties(),defaults=new C();defaults.InitDefault();
 for(const key of fields){assert.equal(new C()[key],undefined);assert.equal(defaults[key],false,'native default must expose disabled capability');}
 const base=new C();base.ParagraphComposer=true;base.OpticalMarginAlignment=false;
 const child=new C();child.OpticalMarginAlignment=true;
 const effective=base.Copy();effective.Merge(child);
 assert.equal(effective.ParagraphComposer,true);assert.equal(effective.OpticalMarginAlignment,true);
 child.ParagraphComposer=false;effective.Merge(child);assert.equal(effective.ParagraphComposer,false);
 child.ParagraphComposer=undefined;const inherited=base.Copy();inherited.Merge(child);assert.equal(inherited.ParagraphComposer,true);
});

test('native copy, equality, compare, emptiness and diffs retain explicit composition values',()=>{
 const C=nativeParagraphProperties(),empty=new C();
 assert.equal(empty.IsEmpty(),true);
 for(const key of fields){
  const own=new C();own[key]=false;assert.equal(own.IsEmpty(),false,key);
  assert.equal(own.Copy()[key],false);assert.equal(own.IsEqual(empty),false);
  assert.equal(own.Compare(own.Copy())[key],false);assert.equal(own.GetDiff(empty)[key],false);
  const from=new C();from.Set_FromObject(own);assert.equal(from[key],false);
 }
});

test('native history property binary roundtrip preserves false, true and inherited without moving trailing data',()=>{
 const C=nativeParagraphProperties();
 for(const a of [undefined,false,true])for(const b of [undefined,false,true]){
  const p=new C();p.ParagraphComposer=a;p.OpticalMarginAlignment=b;
  const bytes=Buffer.alloc(8192);let at=0;
  const writer={GetCurPosition:()=>at,Skip:n=>{at+=n;},Seek:n=>{at=n;},WriteLong:n=>{bytes.writeInt32LE(n,at);at+=4;},WriteBool:n=>{bytes.writeUInt8(n?1:0,at++);},WriteByte:n=>{bytes.writeUInt8(n,at++);},WriteDouble:n=>{bytes.writeDoubleLE(n,at);at+=8;}};
  p.Write_ToBinary(writer);writer.WriteLong(0x12345678);at=0;
  const reader={GetLong:()=>{const n=bytes.readInt32LE(at);at+=4;return n;},GetBool:()=>!!bytes.readUInt8(at++),GetByte:()=>bytes.readUInt8(at++),GetDouble:()=>{const n=bytes.readDoubleLE(at);at+=8;return n;}};
  const restored=new C();restored.Read_FromBinary(reader);
  assert.equal(restored.ParagraphComposer,a);assert.equal(restored.OpticalMarginAlignment,b);assert.equal(reader.GetLong(),0x12345678);
 }
});

test('DOCX style maps remap imported identities and retain independent false and inheritance',()=>{
 const f=compositionFixture(),base=f.style('base'),child=f.style('child');child.BasedOn='base';
 f.properties.set('ParagraphComposer',JSON.stringify({version:2,styles:[{id:'oldBase',enabled:true},{id:'oldChild',enabled:false}]}));
 f.properties.set('OpticalMarginAlignment',JSON.stringify({version:2,styles:[{id:'oldChild',enabled:true}]}));
 assert.equal(typeof f.api.restore,'function','native load hook API missing');
 f.api.restore(f.doc,{oldBase:{style:base},oldChild:{style:child}});
 assert.equal(base.ParaPr.ParagraphComposer,true);assert.equal(child.ParaPr.ParagraphComposer,false);
 assert.equal(base.ParaPr.OpticalMarginAlignment,undefined);assert.equal(child.ParaPr.OpticalMarginAlignment,true);
 f.api.prepare(f.doc);
 assert.deepEqual(JSON.parse(f.properties.get('ParagraphComposer')),{version:2,styles:[{id:'base',enabled:true},{id:'child',enabled:false}]});
 assert.deepEqual(JSON.parse(f.properties.get('OpticalMarginAlignment')),{version:2,styles:[{id:'child',enabled:true}]});
});

test('legacy global flags migrate once into paragraph styles and stop acting as a layout switch',()=>{
 const f=compositionFixture(),a=f.style('a'),b=f.style('b'),character=f.style('character',3);
 f.properties.set('ParagraphComposer','{"version":1,"enabled":true}');f.properties.set('OpticalMarginAlignment','{"version":1,"enabled":false}');
 assert.equal(typeof f.api.restore,'function');f.api.restore(f.doc,{a:{style:a},b:{style:b},character:{style:character}});
 assert.equal(a.ParaPr.ParagraphComposer,true);assert.equal(b.ParaPr.ParagraphComposer,true);assert.equal(a.ParaPr.OpticalMarginAlignment,false);
 assert.equal(character.ParaPr.ParagraphComposer,undefined);
 a.ParaPr.ParagraphComposer=false;f.api.prepare(f.doc);
 assert.deepEqual(JSON.parse(f.properties.get('ParagraphComposer')),{version:2,styles:[{id:'a',enabled:false},{id:'b',enabled:true}]});
});

test('unknown, malformed and duplicate style metadata remains intact and never activates imported styles',()=>{
 for(const raw of [null,'{','{"version":3,"enabled":true}','{"version":2,"styles":[{"id":"a","enabled":true},{"id":"a","enabled":false}]}']){
  const f=compositionFixture(),s=f.style('a');f.properties.set('ParagraphComposer',raw);
  assert.equal(typeof f.api.restore,'function');f.api.restore(f.doc,{a:{style:s}});f.api.prepare(f.doc);
  assert.equal(s.ParaPr.ParagraphComposer,undefined);assert.equal(f.properties.get('ParagraphComposer'),raw);assert.equal(f.writes(),0);assert.equal(f.api.compatible(f.doc,'ParagraphComposer'),false);
 }
});

test('an untouched document does not receive composition metadata merely by saving',()=>{
 const f=compositionFixture();f.style('a');assert.equal(typeof f.api.prepare,'function');f.api.prepare(f.doc);assert.equal(f.properties.size,0);
});

});
