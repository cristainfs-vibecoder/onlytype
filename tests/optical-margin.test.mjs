import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../extensions/paragraph-composer/engine.js',import.meta.url),'utf8');
function context(){
 let bboxCalls=0;
 const last={SetUpName:'Original',SetUpSize:11,SetUpStyle:2,SetUpDpi:72};
 const measurer={m_oLastFont:last,SetFontInternal(name,size,style,dpi){Object.assign(last,{SetUpName:name,SetUpSize:size,SetUpStyle:style,SetUpDpi:dpi});}};
 class NativeMeasurer{constructor(){this.m_oLastFont={};this.LastFontOriginInfo={};this.m_oManager={SetStringGID(value){this.m_bStringGID=value;}};}Init(){}SetFontInternal(name,size,style,dpi){Object.assign(this.m_oLastFont,{SetUpName:name,SetUpSize:size,SetUpStyle:style,SetUpDpi:dpi});}}
 const cx={AscWord:{},AscCommon:{CTextMeasurer:NativeMeasurer,g_oTextMeasurer:measurer,c_oVariantTypes:{vtLpwstr:31},align_Left:0,align_Justify:3,changestype_CustomPr:91},AscDFH:{historydescription_CustomProperties_Add:92},AscFonts:{GetGraphemeCodePoints:g=>[g],GetGraphemeWidth:()=>1/12,GetGraphemeBBox(g,size,dpi,active=measurer){bboxCalls++;active.SetFontInternal('Glyph font',size,0,dpi);return {minX:.2*size/12*dpi/25.4,maxX:.8*size/12*dpi/25.4};}}};
 cx.window=cx;vm.runInNewContext(source,cx);
 return {cx,api:cx.AscWord.OpticalMarginAlignment,composer:cx.AscWord.ParagraphComposer,last,bboxCalls:()=>bboxCalls};
}
const item=cp=>({GetCodePoint:()=>cp,GetGrapheme:()=>cp,GetWidth:()=>1,Flags:(12*64)<<16});
test('optical margins have neutral versioned metadata independent from paragraph composition',()=>{
 const {api,composer}=context();assert.ok(api,'optical margin API is absent');
 const props=[{asc_getName:()=> 'OpticalMarginAlignment',asc_getValue:()=>'{"version":1,"enabled":true}'}];
 const doc={CustomProperties:{getAllProperties:()=>props}};
 assert.equal(api.settings(doc).enabled,true);assert.equal(composer.settings(doc).enabled,false);
 props[0]={asc_getName:()=> 'OpticalMarginAlignment',asc_getValue:()=>'{"version":2,"enabled":true}'};
 assert.equal(api.settings(doc).unsupported,true);assert.equal(composer.settings(doc).unsupported,false);
});
test('real glyph extents yield bounded margins for punctuation and letters without changing text or advance',()=>{
 const {api,last,bboxCalls}=context();assert.ok(api,'optical margin API is absent');
 const cache=new Map(),quote=item(0x201c),before={...last};
 const q=api.measure(quote,cache);assert.ok(q.left>.2&&q.left<=.85);assert.ok(q.right>.2&&q.right<=.85);
 const a=api.measure(item(65),cache);assert.ok(a.left>0&&a.left<q.left);assert.ok(a.right>0&&a.right<q.right);
 assert.equal(api.measure(item(77),cache).left,0,'unprofiled letters do not invent an optical correction');
 api.measure(quote,cache);assert.equal(bboxCalls(),2,'one glyph measurement per distinct profiled grapheme and size');
 assert.deepEqual(last,before);assert.equal(quote.GetWidth(),1);assert.equal(quote.GetCodePoint(),0x201c);
});
test('glyph failures restore the font measurer and fail visibly rather than publishing invalid geometry',()=>{
 const {api,cx,last}=context();assert.ok(api,'optical margin API is absent');const before={...last};
 cx.AscFonts.GetGraphemeBBox=(g,size,dpi,active)=>{active.SetFontInternal('Changed',20,1,72);throw Error('glyph unavailable');};
 assert.throws(()=>api.measure(item(65),new Map()),/glyph unavailable/);assert.deepEqual(last,before);
});
test('a multi-letter ligature receives no character-class correction and decomposed accents stay a grapheme',()=>{
 const {api,cx}=context();assert.ok(api,'optical margin API is absent');
 cx.AscFonts.GetGraphemeCodePoints=()=>[65,0x301];assert.ok(api.measure(item(65),new Map()).left>0);
 cx.AscFonts.GetGraphemeCodePoints=()=>[65,86];assert.equal(api.measure(item(65),new Map()).left,0);
});
test('shared native glyph ids do not turn an unprofiled authored character into a profiled letter',()=>{
 const {api,cx}=context();cx.AscFonts.GetGraphemeCodePoints=()=>[65];
 const a=item(65),m={...item(77),GetGrapheme:()=>65},cache=new Map();
 assert.ok(api.measure(a,cache).left>0);assert.equal(api.measure(m,cache).left,0);
});
test('cached immutable graphemes avoid rescanning code points and unprofiled letters need no glyph inspection',()=>{
 const {api,cx}=context(),cache=new Map();let reads=0;
 cx.AscFonts.GetGraphemeCodePoints=g=>{reads++;return [g];};
 const a=item(65),first=api.measure(a,cache);
 for(let i=0;i<100;i++)assert.equal(api.measure(a,cache),first);
 assert.equal(reads,1,'one immutable grapheme inspection per metric identity');
 for(let i=0;i<100;i++)assert.equal(api.measure(item(77),cache).left,0);
 assert.equal(reads,1,'an unprofiled authored letter does not need native glyph metadata');
});
test('the native font origin and glyph-id mode survive bbox measurements',()=>{
 const {api,cx}=context();const measurer=cx.AscCommon.g_oTextMeasurer;
 measurer.LastFontOriginInfo={Name:'Original',Replace:{65:66}};
 measurer.m_oManager={m_bStringGID:true,SetStringGID(value){this.m_bStringGID=value;}};
 const bbox=cx.AscFonts.GetGraphemeBBox;
 cx.AscFonts.GetGraphemeBBox=(...args)=>{const active=args[3];active.LastFontOriginInfo.Name='Changed';active.LastFontOriginInfo.Replace=null;active.m_oManager.SetStringGID(false);return bbox(...args);};
 api.measure(item(65),new Map());assert.equal(measurer.LastFontOriginInfo.Name,'Original');assert.deepEqual(measurer.LastFontOriginInfo.Replace,{65:66});assert.equal(measurer.m_oManager.m_bStringGID,true);
});
test('tracking is included in optical ink excess and in the metric cache identity',()=>{
 const {api,cx}=context();cx.AscFonts.GetGraphemeBBox=(g,size,dpi)=>({minX:.2*size/12*dpi/25.4,maxX:.9*size/12*dpi/25.4});
 const normal=item(0x201c),tracked={...normal,GetWidth:()=>.8},cache=new Map();
 api.measure(normal,cache);const actual=api.measure(tracked,cache);
 assert.ok(Math.abs(actual.inkRight-.1)<1e-9);assert.ok(Math.abs(actual.right-.355)<1e-9);
});
test('integer native pixel bounds do not erase small letter protrusion',()=>{
 const {api,cx}=context();
 // CacheGlyph floors native 26.6 bounds to whole pixels. A small negative
 // bearing therefore becomes -1pt at 72dpi, larger than the optical fraction.
 cx.AscFonts.GetGraphemeBBox=(g,size,dpi)=>({minX:Math.floor(-.02*size/12*dpi/25.4),maxX:Math.floor(2.78*size/12*dpi/25.4)});
 const a={...item(65),GetWidth:()=>3};
 const result=api.measure(a,new Map());
 assert.ok(result.left>.15&&result.left<.3,`letter protrusion erased: ${result.left}`);
 assert.ok(result.inkLeft>-.05,'measurement retains the small native bearing');
});
test('authored sizes share one canonical native context while an unrelated active font stays intact',()=>{
 const {api,cx,last}=context(),global=cx.AscCommon.g_oTextMeasurer;
 const activeFont={name:'Other active font',dpi:72},file={name:'Other last file'};
 global.LastFontFile=file;global.m_oManager={m_pFont:activeFont};
 const before={...last},contexts=new Set(),sizes=new Set(),bbox=cx.AscFonts.GetGraphemeBBox;
 cx.AscFonts.GetGraphemeBBox=(g,size,dpi,measurer)=>{assert.notEqual(measurer,global);contexts.add(measurer);sizes.add(size);return bbox(g,size,dpi,measurer);};
 let ratio;
 for(const size of [6,11,12,48]){
  const a={...item(65),Flags:(size*64)<<16,GetWidth:()=>size/12};
  const left=api.measure(a,new Map()).left/size;
  if(ratio!==undefined)assert.ok(Math.abs(left-ratio)<1e-12);ratio=left;
 }
 assert.equal(contexts.size,1);assert.deepEqual([...sizes],[576]);
 assert.deepEqual(last,before);assert.equal(global.LastFontFile,file);assert.equal(global.m_oManager.m_pFont,activeFont);assert.equal(activeFont.dpi,72);
});
test('both options apply atomically through the document history and unsupported metadata is preserved',()=>{
 const {composer,api}=context();assert.equal(typeof composer.applySettings,'function');
 const props=[];let starts=0,ends=0,recalcs=0,writes=0,locked=false;
 const doc={CustomProperties:{getAllProperties:()=>props,AddProperty(name,type,value){writes++;const p={asc_getName:()=>name,asc_getValue:()=>value};const i=props.findIndex(x=>x.asc_getName()===name);if(i<0)props.push(p);else props[i]=p;}},
 IsSelectionLocked:()=>locked,StartAction(){starts++;},FinalizeAction(){ends++;},Recalculate(){recalcs++;}};
 assert.equal(composer.applySettings(doc,true,true),true);assert.equal(starts,1);assert.equal(ends,1);assert.equal(writes,2);assert.equal(recalcs,1);
 assert.equal(api.settings(doc).enabled,true);assert.equal(composer.settings(doc).enabled,true);
 assert.equal(composer.applySettings(doc,true,true),false);assert.equal(starts,1);
 locked=true;assert.equal(composer.applySettings(doc,false,false),false);assert.equal(writes,2);locked=false;
 props[0]={asc_getName:()=> 'ParagraphComposer',asc_getValue:()=>'{"version":9,"enabled":true}'};
 assert.equal(composer.applySettings(doc,undefined,false),true);assert.equal(api.settings(doc).enabled,false);
 assert.equal(props[0].asc_getValue(),'{"version":9,"enabled":true}');
 assert.throws(()=>composer.applySettings(doc,false,false),/incompatível/);assert.equal(writes,3);
});
