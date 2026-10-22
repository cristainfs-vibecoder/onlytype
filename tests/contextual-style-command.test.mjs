import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const source=await readFile(new URL('../extensions/style-editor/plugin/commands.js',import.meta.url),'utf8');
function write(changes,{type='paragraph',available=true}={}){
 const calls=[],definition={styleId:'stable',pPr:{ind:{firstLine:720}}};
 const style={GetType:()=>type,GetName:()=> 'Título',ToJSON:()=>JSON.stringify(definition),GetTextPr:()=>({}),GetParaPr:()=>({}),SetName:n=>{calls.push(['rename',n]);return true}};
 if(available)style.SetNoIndentAfter=value=>{calls.push(['rule',value]);return true};
 const result=runInNewContext(source+'\nwriteStyle()',{Api:{GetDocument:()=>({GetStyle:()=>style,GetAllStyles:()=>[style]})},Asc:{scope:{styleName:'Título',styleDefinition:JSON.stringify(definition),styleChanges:changes}}});
 return {result,calls,definition};
}
test('style dialog writes the new rule through the native API without replacing paragraph formatting',()=>{
 for(const value of [true,false]){const {result,calls,definition}=write({noIndentAfter:value});assert.equal(result.saved,true);assert.deepEqual(calls,[['rule',value]]);assert.equal(definition.pPr.ind.firstLine,720)}
});
test('marking and renaming are one command on the existing style',()=>{const {result,calls}=write({name:'Novo título',noIndentAfter:true});assert.equal(result.saved,true);assert.deepEqual(calls,[['rename','Novo título'],['rule',true]])});
test('unsupported engines, character styles and invalid values reject before any rename or formatting write',()=>{
 for(const [value,options]of [[true,{available:false}],[true,{type:'character'}],['true',{}],[null,{}]]){const {result,calls}=write({name:'Novo título',noIndentAfter:value},options);assert.ok(result.error);assert.deepEqual(calls,[])}
});
test('linked paragraph styles can change only the contextual rule without touching their formatting',()=>{
 const calls=[],style={GetType:()=> 'paragraph',ToJSON:()=>'{"link":"paired"}',GetTextPr:()=>{throw Error('Linked formatting accessed')},SetNoIndentAfter:value=>{calls.push(value);return true}};
 const result=runInNewContext(source+'\nwriteStyle()',{Api:{GetDocument:()=>({GetStyle:()=>style})},Asc:{scope:{styleName:'Título vinculado',styleChanges:{noIndentAfter:true}}}});
 assert.equal(result.saved,true);assert.deepEqual(calls,[true]);
});
