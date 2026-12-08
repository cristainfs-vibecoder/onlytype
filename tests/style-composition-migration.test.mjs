import test from 'node:test';
import assert from 'node:assert/strict';
import {compositionFixture} from './fixtures/style-composition-native.mjs';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/word/Editor/Styles/para-spacing.js');
describe('style-composition-migration', { skip }, async () => {
test('legacy activation migrates native default styles even when the importer did not provide their definitions',()=>{
 const f=compositionFixture(),normal=f.style('normal'),imported=f.style('imported');
 f.properties.set('ParagraphComposer','{"version":1,"enabled":true}');
 f.properties.set('OpticalMarginAlignment','{"version":1,"enabled":false}');
 f.api.restore(f.doc,{sourceImported:{style:imported}});
 assert.equal(normal.ParaPr.ParagraphComposer,true,'native default style was also active under the legacy document setting');
 assert.equal(normal.ParaPr.OpticalMarginAlignment,false);assert.equal(imported.ParaPr.ParagraphComposer,true);
 f.api.prepare(f.doc);assert.deepEqual(JSON.parse(f.properties.get('ParagraphComposer')),{version:2,styles:[{id:'imported',enabled:true},{id:'normal',enabled:true}]});
});

});
