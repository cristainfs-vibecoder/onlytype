import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/common/libfont/grapheme.js');
describe('optical-grapheme-bounds', { skip }, async () => {

for(const multiple of [false,true])test('native grapheme ink bounds match drawing positions including offsets, multi='+multiple,()=>{
 const boxes={1:{fMinX:0,fMaxX:1,fMinY:-1,fMaxY:2},2:{fMinX:-.5,fMaxX:.5,fMinY:0,fMaxY:1}};
 const cx={AscFonts:{GRAPHEME_COEF:.01},AscCommon:{FontNameMap:{GetName:()=> 'Fixture'},g_oTextMeasurer:{SetFontInternal(){},GetBBox:id=>boxes[id]}}};cx.window=cx;
 vm.runInNewContext(readFileSync('validation/sources/sdkjs/common/libfont/grapheme.js','utf8'),cx);
 const f=cx.AscFonts;f.InitGrapheme(1,0);f.AddGlyphToGrapheme(1,10,2,-3,1);if(multiple)f.AddGlyphToGrapheme(2,0,0,-7,4);
 const points=multiple?[65,0x301]:[65],id=f.GetGrapheme({getCount:()=>points.length,get:i=>points[i]}),drawn=[];
 f.DrawGrapheme(id,{SetFontInternal(){},tg(gid,x,y){drawn.push({gid,x,y});}},0,0,10);
 const expected={minX:Infinity,maxX:-Infinity,minY:Infinity,maxY:-Infinity};
 for(const {gid,x,y} of drawn){const b=boxes[gid],k=25.4/72;expected.minX=Math.min(expected.minX,x+b.fMinX*k);expected.maxX=Math.max(expected.maxX,x+b.fMaxX*k);expected.minY=Math.min(expected.minY,-y+b.fMinY*k);expected.maxY=Math.max(expected.maxY,-y+b.fMaxY*k);}
 const actual=f.GetGraphemeBBox(id,10,72);
 for(const key of Object.keys(expected))assert.ok(Math.abs(actual[key]*25.4/72-expected[key])<1e-12,key+' disagrees with native glyph drawing');
});
test('native grapheme bounds can use an isolated measurer without touching global font state',()=>{
 const cx={AscFonts:{GRAPHEME_COEF:.01},AscCommon:{FontNameMap:{GetName:()=> 'Fixture'},g_oTextMeasurer:{SetFontInternal(){throw Error('global font context touched');}}}};cx.window=cx;
 vm.runInNewContext(readFileSync('validation/sources/sdkjs/common/libfont/grapheme.js','utf8'),cx);
 const f=cx.AscFonts;f.InitGrapheme(1,0);f.AddGlyphToGrapheme(1,10,0,0,0);const id=f.GetGrapheme({getCount:()=>1,get:()=>65});
 let setups=0;const isolated={SetFontInternal(){setups++;},GetBBox:()=>({fMinX:0,fMaxX:2,fMinY:0,fMaxY:3})};
 const bounds=f.GetGraphemeBBox(id,10,72,isolated);
 assert.equal(setups,1);assert.equal(bounds.maxX,2);
});

});
