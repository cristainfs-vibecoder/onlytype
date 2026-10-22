import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
const levels = () => Array.from({length:9},(_,i)=>({listFormat:'decimal',listText:Array.from({length:i+1},(_,n)=>'%'+(n+1)).join('.')+'.',listStart:1,listLeft:18*(i+1),listHanging:18,restart:i?'parent':'never',separator:'tab',alignment:'left',markerFont:'inherit',markerSize:null,markerBold:null,markerItalic:null,markerColor:null}));
function fixture(changes) {
 const calls=[];
 const style={GetName:()=> 'Amostra',GetType:()=> 'paragraph',ToJSON:()=>'{"styleId":"test"}',GetTextPr:()=>({}),GetParaPr:()=>({SetNumPr:v=>{calls.push(['remove',v]);return true;}})};
 const num={GetLevel:i=>({SetCustomType:(...a)=>{calls.push(['format',i,...a]);return true},SetStart:()=>true,SetSuff:()=>true,SetRestart:()=>true,GetParaPr:()=>({SetIndLeft:()=>true,SetIndFirstLine:()=>true}),GetTextPr:()=>({SetFontFamily:()=>true}),LinkWithStyle:s=>{calls.push(['link',i]);assert.equal(s,style);return true;}})};
 const doc={GetStyle:()=>style,GetAllStyles:()=>[],GetAllParagraphs:()=>[],CreateNumbering:t=>{calls.push(['create',t]);return num;}};
 const scope={styleName:'Amostra',styleChanges:{numbering:changes}};
 const context={Api:{GetDocument:()=>doc},Asc:{scope}};
 return {calls,context,doc,run:(preflight=false)=>runInNewContext(source+'\nwriteStyle('+(preflight?'Api,Asc.scope':'')+')',context)};
}
test('create is validated without allocating numbering; commit uses native creation and binding',()=>{
 const f=fixture({create:'numbered',id:'__new__',level:0,levels:levels()});
 assert.equal(f.run(true).validated,true);assert.deepEqual(f.calls,[]);
 assert.equal(f.run().saved,true);assert.deepEqual(f.calls[0],['create','numbered']);assert.deepEqual(f.calls.at(-1),['link',0]);
});
test('removing a style binding uses SetNumPr without deleting the shared list',()=>{
 const f=fixture({remove:true});assert.equal(f.run().saved,true);assert.deepEqual(f.calls,[['remove',null]]);
});
test('invalid references and marker formatting fail before native creation',()=>{
 for(const patch of [{listText:'%9.'},{markerSize:-2},{markerColor:'red'},{listFormat:'bogus'}]){
  const l=levels();Object.assign(l[0],patch);const f=fixture({create:'numbered',id:'__new__',level:0,levels:l});
  assert.ok(f.run().error);assert.deepEqual(f.calls,[]);
 }
});

function existingCase(rawFonts, stale = false) {
 const calls=[];const oldLevels=Array.from({length:9},(_,i)=>({numFmt:{val:'decimal'},lvlText:'%'+(i+1)+'.',lvlJc:'left',...(i===0?{pStyle:'A',rPr:{rFonts:rawFonts}}:{})}));
 const json=JSON.stringify({num:{old:{abstractNumId:'abstract',lvlOverride:[]}},abstractNum:{abstract:{lvl:oldLevels}}});
 let ownerBound=stale;
 const nativeLevel={GetLevelIndex:()=>0,GetNumbering:()=>({ToJSON:()=>'{"num":{"current":{}}}'}),LinkWithStyle:()=>{ownerBound=true;calls.push('restore');return true;}};
 const owner={GetName:()=> 'A',GetType:()=> 'paragraph',ToJSON:()=>'{"styleId":"A"}',GetParaPr:()=>({GetNumPr:()=>ownerBound?nativeLevel:null})};
 const numbering={ToJSON:()=>json,GetLevel:()=>({SetCustomType:()=>{calls.push('format');return true;},LinkWithStyle:()=>{ownerBound=false;calls.push('link');return true;}})};
 const candidate={GetNumbering:()=>numbering,GetLevelIndex:()=>0};
 const target={GetName:()=> 'B',GetType:()=> 'paragraph',ToJSON:()=>'{"styleId":"B"}',GetParaPr:()=>({GetNumPr:()=>null}),GetTextPr:()=>({})};
 const doc={GetStyle:()=>target,GetAllStyles:()=>[owner,target],GetAllParagraphs:()=>[{GetNumbering:()=>candidate}]};
 const next=levels();next.forEach((n,i)=>{n.listText=oldLevels[i].lvlText;n.listLeft=0;n.listHanging=0;});next[0].listText='Art. %1';
 const context={Api:{GetDocument:()=>doc},Asc:{scope:{styleName:'B',styleChanges:{numbering:{id:'old',level:0,baseline:json,levels:stale?[]:next}}}}};
 return {calls,get ownerBound(){return ownerBound},run:()=>runInNewContext(source+'\nwriteStyle()',context)};
}
test('format edit preserves noncanonical imported font slots and hints by rejecting before mutation',()=>{
 for(const fonts of [{hAnsi:'Imported Font'},{ascii:'Arial',hAnsi:'Arial',eastAsia:'Arial',cs:'Arial',hint:'eastAsia'}]){
  const f=existingCase(fonts);assert.match(f.run().error,/tipografia/);assert.deepEqual(f.calls,[]);
 }
});
test('reusing an obsolete pStyle restores its owner current native binding',()=>{
 const f=existingCase(undefined,true);assert.equal(f.run().saved,true);assert.equal(f.ownerBound,true);assert.deepEqual(f.calls,['link','restore']);
});
