import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Document.js');
import test from 'node:test';import assert from 'node:assert/strict';import{readFile}from'node:fs/promises';import{runInNewContext}from'node:vm';
test('native current section requests one current paragraph rather than the selected-paragraph array overload', { skip },async()=>{
 const source=await readFile(new URL('../validation/sources/sdkjs/word/Editor/Document.js',import.meta.url),'utf8');
 const begin=source.indexOf('CDocument.prototype.controller_GetCurrentSectionPr = function()'),end=source.indexOf('CDocument.prototype.controller_AddContentControl',begin);
 assert.ok(begin>=0&&end>begin);function CDocument(){};runInNewContext(source.slice(begin,end),{CDocument});
 const paragraph={},current={id:'current'},final={id:'final'};
 const document=new CDocument();document.controller_GetCurrentParagraph=(ignore,array)=>array===null?paragraph:undefined;document.SectionsInfo={GetSectPrByElement:p=>p===paragraph?current:final};
 assert.equal(document.controller_GetCurrentSectionPr(),current);
});
