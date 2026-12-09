import { translateError } from './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from './style-i18n-fixture.mjs';
const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
const levels = () => Array.from({length:9},(_,i)=>({listFormat:'decimal',listText:Array.from({length:i+1},(_,n)=>'%'+(n+1)).join('.')+'.',listStart:1,listLeft:18*(i+1),listHanging:18,restart:i?'parent':'never',separator:'tab',alignment:'left',markerFont:'inherit',markerSize:null,markerBold:null,markerItalic:null,markerColor:null}));
function fixture(changes) {
 const calls=[],stored={};
 const style={GetName:()=> 'Amostra',GetType:()=> 'paragraph',ToJSON:()=>'{"styleId":"test"}',GetTextPr:()=>({}),GetParaPr:()=>({ParaPr:{},SetNumPr(v){calls.push([v?'bind':'remove',v?true:null]);this.ParaPr.NumPr=v?{NumId:'created'}:undefined;return true;}}),SetParaPr:p=>{assert.equal(typeof p.SetNumPr,'function');Object.assign(stored,p.ParaPr);calls.push(['commit']);return true;}};
 const num={GetLevel:i=>({SetCustomType:(...a)=>{calls.push(['format',i,...a]);return true},SetStart:()=>true,SetSuff:()=>true,SetRestart:()=>true,GetParaPr:()=>({SetIndLeft:()=>true,SetIndFirstLine:()=>true}),GetTextPr:()=>({SetFontFamily:()=>true}),LinkWithStyle:s=>{calls.push(['link',i]);assert.equal(s,style);return true;}})};
 const nativeLevels=Array.from({length:9},()=>({PStyle:undefined,Copy(){return {...this}},GetPStyle(){return this.PStyle},SetPStyle(id){this.PStyle=id}}));
 num.Num={GetId:()=> 'created',GetLvl:i=>nativeLevels[i],SetLvl:(copy,i)=>{nativeLevels[i]=copy;calls.push(['link',i]);}};
 const doc={GetStyle:()=>style,GetAllStyles:()=>[],GetAllParagraphs:()=>[],CreateNumbering:t=>{calls.push(['create',t]);return num;}};
 const scope={styleName:'Amostra',styleChanges:{numbering:changes}};
 const context={AscBuilder:{ApiNumbering:function(){return numbering}},Api:{GetDocument:()=>doc},AscWord:{NumPr:class{constructor(id,lvl){this.NumId=id;this.Lvl=lvl;}}},Asc:{scope}};
 return {calls,stored,context,doc,run:(preflight=false)=>runInNewContext(source+'\nwriteStyle('+(preflight?'Api,Asc.scope':'')+')',context)};
}
test('create is validated without allocating numbering; commit uses native creation and binding',()=>{
 const f=fixture({create:'numbered',id:'__new__',level:0,levels:levels()});
 assert.equal(f.run(true).validated,true);assert.deepEqual(f.calls,[]);
 assert.equal(f.run().saved,true);assert.deepEqual(f.calls[0],['create','numbered']);assert.ok(f.calls.some(call=>call[0]==='link'&&call[1]===0));assert.deepEqual(f.calls.at(-1),['commit']);
});
test('removing a style binding commits detached ParaPr without deleting the shared list',()=>{
 const f=fixture({remove:true});assert.equal(f.run().saved,true);assert.deepEqual(f.calls,[['commit']]);assert.equal(f.stored.NumPr.NumId,0);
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
 const owner={GetName:()=> 'A',GetType:()=> 'paragraph',ToJSON:()=>'{"styleId":"A"}',GetParaPr:()=>({ParaPr:{NumPr:ownerBound?{NumId:'current',Lvl:0}:undefined},GetNumPr:()=>ownerBound?nativeLevel:null})};
 const numbering={ToJSON:()=>json,GetLevel:()=>({SetCustomType:()=>{calls.push('format');return true;},LinkWithStyle:()=>{ownerBound=false;calls.push('link');return true;}})};
 let nativeOwner={PStyle:'A',Copy(){return {...this}},GetPStyle(){return this.PStyle},SetPStyle(id){this.PStyle=id}};
 numbering.Num={GetId:()=> 'old',GetLvl:()=>nativeOwner,SetLvl:copy=>{nativeOwner=copy;calls.push('owner');}};
 const candidate={GetNumbering:()=>numbering,GetLevelIndex:()=>0};
 const target={GetName:()=> 'B',GetType:()=> 'paragraph',ToJSON:()=>'{"styleId":"B"}',GetParaPr:()=>({ParaPr:{},GetNumPr:()=>null,SetNumPr(){this.ParaPr.NumPr={NumId:'old'};return true}}),SetParaPr:()=>calls.push('commit'),GetTextPr:()=>({})};
 const doc={Document:{GetNumbering:()=>({GetNum:()=>numbering.Num})},GetStyle:()=>target,GetAllStyles:()=>[owner,target],GetAllParagraphs:()=>[{GetNumbering:()=>candidate}]};
 const next=levels();next.forEach((n,i)=>{n.listText=oldLevels[i].lvlText;n.listLeft=0;n.listHanging=0;});next[0].listText='Art. %1';
 const context={AscBuilder:{ApiNumbering:function(){return numbering}},Api:{GetDocument:()=>doc},Asc:{scope:{styleName:'B',styleChanges:{numbering:{id:'old',level:0,baseline:json,levels:stale?[]:next}}}}};
 return {calls,get ownerBound(){return ownerBound},run:()=>runInNewContext(source+'\nwriteStyle()',context)};
}
test('format edit preserves noncanonical imported font slots and hints by rejecting before mutation',()=>{
 for(const fonts of [{hAnsi:'Imported Font'},{ascii:'Arial',hAnsi:'Arial',eastAsia:'Arial',cs:'Arial',hint:'eastAsia'}]){
  const f=existingCase(fonts);assert.match(translateError(f.run()),/tipografia/);assert.deepEqual(f.calls,[]);
 }
});
test('reusing an obsolete pStyle leaves its owner current native binding untouched',()=>{
 const f=existingCase(undefined,true);assert.equal(f.run().saved,true);assert.equal(f.ownerBound,true);assert.deepEqual(f.calls,['owner','commit']);
});
