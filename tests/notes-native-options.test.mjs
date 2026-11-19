import test from 'node:test';import assert from 'node:assert/strict';import{readFile}from'node:fs/promises';import{runInNewContext}from'node:vm';
test('custom-mark settings keep native restart but do not replace numeric format or start',async()=>{
 function CDocument(){};class Props{put_Pos(v){this.position=v;}put_NumRestart(v){this.restart=v;}put_NumStart(v){this.start=v;}put_NumFormat(v){this.format=v;}}
 const code=await readFile(new URL('../extensions/notes/engine.js',import.meta.url),'utf8');runInNewContext(code,{CDocument,Asc:{CAscFootnotePr:Props},AscCommon:{},AscDFH:{historydescription_Document_SetFootnotePr:1}});
 let saved;const d=new CDocument();Object.assign(d,{IsSelectionLocked:(type,additional,fast,ignore,callback)=>callback(false),CollaborativeEditing:{Have_OtherChanges:()=>false},GetFootnotesList:()=>[],GetCurrentSectionPr:()=>d.section,section:{},CustomProperties:{getAllProperties:()=>[],AddProperty(){}},GetLocalNoteBounds:()=>({widthMm:100,markWidthMm:2}),StartAction(){},FinalizeAction(){},Recalculate(){},private_SetFootnotePr:p=>saved=p});
 assert.equal(await d.ApplyLocalNoteSettings({footnote:{format:'custom',mark:'†',start:12,restart:1,position:2,punctuation:'.',spacing:'space',tabMm:7.5,applyToAll:true}},'footnote',false),true);
 assert.equal(saved.restart,1);assert.equal(saved.format,undefined);assert.equal(saved.start,undefined);
});
