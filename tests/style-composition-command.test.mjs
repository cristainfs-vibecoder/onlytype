import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {compositionFixture} from './fixtures/style-composition-native.mjs';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/word/Editor/Styles/para-spacing.js');
describe('style-composition-command', { skip }, async () => {
const source=readFileSync('extensions/style-editor/plugin/commands.js','utf8');
function fixture(type='paragraph', pluginFrame=false){
 const f=compositionFixture();let stored=new f.CParaPr(),writes=0;stored.Spacing.After=7;
 const style={
  Style:{},
  GetType:()=>type, ToJSON:()=>JSON.stringify({styleId:'own',basedOn:style.Style.BasedOn,pPr:stored}),
  GetTextPr:()=>({}), GetParaPr:()=>({ParaPr:stored.Copy()}),
  SetParaPr(value){stored=value.ParaPr.Copy();writes++;},
  SetNoIndentAfter(value){style.Style.NoIndentAfter=value ?? undefined;writes++;return true;},
  SetNoSpacingAfter(value){style.Style.NoSpacingAfter=value ?? undefined;writes++;return true;},
 };
 const api={GetDocument:()=>({GetStyle:()=>style,Document:f.doc})};
 const execute=(styleChanges,baseline,preflight=false)=>vm.runInNewContext(source+(preflight?'\nwriteStyle(Api,Asc.scope)':'\nwriteStyle()'),{Api:api,...(pluginFrame?{window:{parent:{AscWord:f.cx.AscWord}}}:{AscWord:f.cx.AscWord}),Asc:{scope:{styleName:'Test',styleChanges,...baseline}}});
 const run=(patch,preflight=false)=>execute({paragraphNative:patch},undefined,preflight);
 const baseline=()=>({styleDefinition:style.ToJSON(),styleTypography:{paragraph:stored.Copy(),noIndentAfter:style.Style.NoIndentAfter,noSpacingAfter:style.Style.NoSpacingAfter}});
 return {...f,run,execute,baseline,style,get stored(){return stored;},get writes(){return writes;}};
}

test('style editor accepts both flags in one native paragraph delta and null restores inheritance',()=>{
 const f=fixture();assert.equal(f.run({ParagraphComposer:true,OpticalMarginAlignment:false},true).validated,true);assert.equal(f.writes,0);
 let result=f.run({ParagraphComposer:true,OpticalMarginAlignment:false});assert.equal(result.saved,true,result.error);assert.equal(f.writes,1);
 assert.equal(f.stored.ParagraphComposer,true);assert.equal(f.stored.OpticalMarginAlignment,false);assert.equal(f.stored.Spacing.After,7);
 result=f.run({ParagraphComposer:null});assert.equal(result.saved,true,result.error);assert.equal(f.stored.ParagraphComposer,undefined);assert.equal(f.stored.OpticalMarginAlignment,false);
});

test('composition authoring rejects character and table styles, malformed values and incompatible profiles before mutation',()=>{
 for(const [type,patch,raw] of [['run',{ParagraphComposer:true}],['table',{ParagraphComposer:true}],['paragraph',{OpticalMarginAlignment:'true'}],['paragraph',{ParagraphComposer:true},'{"version":9}']]){
  const f=fixture(type);if(raw)f.properties.set('ParagraphComposer',raw);assert.ok(f.run(patch).error);assert.equal(f.writes,0);if(raw)assert.equal(f.properties.get('ParagraphComposer'),raw);
 }
});

test('native style reader exposes composition defaults and retains explicit false as an owned value',()=>{
 const f=compositionFixture(),properties=new f.CParaPr();properties.InitDefault();
 const read=vm.runInNewContext(source+'\nnativePropertyReader(api).paragraph(properties)',{api:{GetDocument:()=>({})},properties});
 assert.equal(read.ParagraphComposer,false);assert.equal(read.OpticalMarginAlignment,false);
});

test('plugin preflight resolves the native composer from the parent editor frame',()=>{
 const f=fixture('paragraph',true);
 const result=f.run({ParagraphComposer:false,OpticalMarginAlignment:true},true);
 assert.equal(result.validated,true,result.error);assert.equal(f.writes,0);
});


test('coediting reuses the current native paragraph while applying disjoint typography and flow changes', () => {
 const f = fixture();
 assert.equal(f.run({ParagraphComposer:false,OpticalMarginAlignment:true,OpticalIntensity:40801}).saved,true);
 const baseline = f.baseline();
 assert.equal(f.execute({paragraphNative:{ParagraphComposer:true}},baseline).saved,true);
 const optical = f.execute({paragraphNative:{OpticalMarginAlignment:true,OpticalIntensity:40803}},baseline);
 assert.equal(optical.saved,true,optical.error);
 for (const changes of [{noIndentAfter:false},{noSpacingAfter:true}]) {
  const result = f.execute(changes,baseline);
  assert.equal(result.saved,true,result.error);
 }
 assert.equal(f.stored.ParagraphComposer,true);
 assert.equal(f.stored.OpticalIntensity,40803);
 assert.equal(f.stored.Spacing.After,7);
 assert.equal(f.style.Style.NoIndentAfter,false);
 assert.equal(f.style.Style.NoSpacingAfter,true);
});

test('coediting rejects a changed baseline for the same authored field or a different style base', () => {
 const f = fixture();
 const baseline = f.baseline();
 assert.equal(f.execute({noIndentAfter:false},baseline).saved,true);
 const sameFlowField = f.execute({noIndentAfter:true},baseline);
 assert.match(sameFlowField.error,/O estilo mudou/);
 assert.equal(f.style.Style.NoIndentAfter,false);
 assert.equal(f.run({ParagraphComposer:true}).saved,true);
 assert.match(f.execute({paragraphNative:{ParagraphComposer:false}},baseline).error,/O estilo mudou/);
 f.style.Style.BasedOn='another';
 assert.match(f.execute({paragraphNative:{OpticalMarginAlignment:true}},baseline).error,/O estilo mudou/);
 assert.equal(f.writes,2);
});

});
