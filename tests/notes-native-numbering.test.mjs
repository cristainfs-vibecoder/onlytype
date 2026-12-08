import{readFile}from'node:fs/promises';
import{runInNewContext}from'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Paragraph/recalc/wrap-recalc-state.js');
describe('notes-native-numbering', { skip }, async () => {

const source=await readFile(new URL('../validation/sources/sdkjs/word/Editor/Paragraph/recalc/wrap-recalc-state.js',import.meta.url),'utf8');
const a=source.indexOf('WrapRecalcState.prototype.GetEndnoteReferenceNumber ='),b=source.indexOf('WrapRecalcState.prototype.GetEndnoteReferenceCount',a);function WrapRecalcState(){};runInNewContext(source.slice(a,b),{WrapRecalcState});
const reference=(number,custom)=>({Number:number,IsCustomMarkFollows:()=>custom});
test('native automatic endnote following a custom mark in the same line retains configured start',()=>{
 const custom=reference(11,true),auto=reference(1,false),state=new WrapRecalcState();state.Endnotes=[{EndnoteReference:custom},{EndnoteReference:auto}];
 assert.equal(state.GetEndnoteReferenceNumber(auto),12);
});
test('native counting skips consecutive custom marks and retains normal sequences',()=>{
 const first=reference(11,true),second=reference(11,true),auto=reference(1,false),next=reference(1,false),state=new WrapRecalcState();state.Endnotes=[first,second,auto,next].map(EndnoteReference=>({EndnoteReference}));
 assert.equal(state.GetEndnoteReferenceNumber(second),12);assert.equal(state.GetEndnoteReferenceNumber(auto),12);assert.equal(state.GetEndnoteReferenceNumber(next),13);
 const normal=reference(12,false);state.Endnotes=[normal,auto].map(EndnoteReference=>({EndnoteReference}));assert.equal(state.GetEndnoteReferenceNumber(auto),13);assert.equal(state.GetEndnoteReferenceNumber(normal),-1);
});

});
