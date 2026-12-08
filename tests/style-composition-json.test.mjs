import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {nativeParagraphProperties} from './fixtures/style-composition-native.mjs';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/fromToJSON.js',
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/word/Editor/Styles/para-spacing.js');
describe('style-composition-json', { skip }, async () => {
test('native style JSON preserves inherited, enabled and explicit disabled composition fields for copies and stale checks',()=>{
 const C=nativeParagraphProperties(),source=readFileSync('validation/sources/sdkjs/word/fromToJSON.js','utf8');
 const cx={AscWord:{CParaPr:C},AscCommon:{align_Left:0,align_Right:2,align_Center:1,align_Justify:3,align_Distributed:4}};
 vm.runInNewContext(source.slice(source.indexOf('AscWord.CParaPr.prototype.ToJson ='),source.indexOf('AscWord.CParaPr.FromJson =')),cx);
 for(const enabled of [undefined,false,true]){
  const p=new C();p.ParagraphComposer=enabled;p.OpticalMarginAlignment=enabled;
  const encoded=p.ToJson(true);assert.equal(encoded.paragraphComposer,enabled);assert.equal(encoded.opticalMarginAlignment,enabled);
  const q=new C();q.FromJson(encoded,true);assert.equal(q.ParagraphComposer,enabled);assert.equal(q.OpticalMarginAlignment,enabled);
 }
 const p=new C(),before=JSON.stringify(p.ToJson(true));p.ParagraphComposer=false;assert.notEqual(JSON.stringify(p.ToJson(true)),before,'style definition must detect an external change from inherit to explicit false');
});

});
