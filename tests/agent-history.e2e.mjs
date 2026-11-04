// The driver pauses at READY; operate the native Undo/Redo buttons, then send
// one newline to this test process. It never substitutes a parallel history.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
const id=process.argv[2];if(!/^[a-f0-9-]{36}$/.test(id||''))throw Error('Informe o id fictício de testes.');
const {secret}=JSON.parse(await readFile(new URL('../data/agent/credentials.json',import.meta.url)));
const headers={authorization:`Bearer ${secret}`,'content-type':'application/json'},base='http://localhost:4351/api/agent/v1';
const reader=createInterface({input:process.stdin,terminal:false});let resume;
reader.on('line',()=>resume?.());
async function api(path,body,key){const response=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...headers,...(key?{'idempotency-key':key}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(80000)});const value=await response.json();assert.ok(response.ok,JSON.stringify(value));return value;}
const query=body=>api(`/documents/${id}/queries`,body),blocks=()=>query({type:'read'});
async function act(body){const job=await api(`/documents/${id}/commands`,body,randomUUID());const result=await api(`/commands/${job.id}?wait=true`);assert.equal(result.execution,'applied',JSON.stringify(result));assert.equal(result.save,'saved');return result;}
const results=[];
async function phase(name,check){console.log('READY',name);await new Promise(resolve=>{resume=resolve;});resume=null;await check();results.push(name);console.log('PASS',name);}
try{
  let read=await blocks();const name=read.blocks[2].style;
  const before=(await query({type:'styles',name})).style;
  await act({type:'style.update',target:before.target,changes:{fontSize:23}});
  const after=(await query({type:'styles',name})).style;
  assert.notDeepEqual(after.definition,before.definition);
  await phase('STYLE_UNDO',async()=>assert.deepEqual((await query({type:'styles',name})).style.definition,before.definition));
  await phase('STYLE_REDO',async()=>assert.deepEqual((await query({type:'styles',name})).style.definition,after.definition));
  read=await blocks();const count=read.blocks.filter(block=>block.kind==='table').length;
  await act({type:'table.create',target:read.blocks.filter(block=>block.kind==='paragraph').at(-1).target,rows:1,columns:1,values:[['Histórico API']]});
  await phase('TABLE_UNDO',async()=>assert.equal((await blocks()).blocks.filter(block=>block.kind==='table').length,count));
  await phase('TABLE_REDO',async()=>assert.equal((await blocks()).blocks.filter(block=>block.kind==='table').length,count+1));
  const table=(await blocks()).blocks.find(block=>block.kind==='table'&&block.text.includes('Histórico API'));assert.ok(table);
  await act({type:'table.delete',target:table.target});
  assert.equal((await query({type:'notes',kind:'endnote'})).notes.length,0);
  await act({type:'note.insert',target:(await blocks()).blocks[0].target,offset:3,kind:'endnote',text:'Nota para testar histórico.'});
  await phase('NOTE_UNDO',async()=>assert.equal((await query({type:'notes',kind:'endnote'})).notes.length,0));
  await phase('NOTE_REDO',async()=>assert.equal((await query({type:'notes',kind:'endnote'})).notes.length,1));
  await act({type:'note.delete',target:(await query({type:'notes',kind:'endnote'})).notes[0].target});
  assert.equal((await query({type:'comments'})).comments.length,0);
  await act({type:'comment.add',target:(await blocks()).blocks[0].target,start:0,end:5,text:'Comentário para testar histórico.'});
  await phase('COMMENT_UNDO',async()=>assert.equal((await query({type:'comments'})).comments.length,0));
  await phase('COMMENT_REDO',async()=>assert.equal((await query({type:'comments'})).comments.length,1));
  await act({type:'comment.delete',target:(await query({type:'comments'})).comments[0].target});
  await writeFile(new URL('../validation/agent-api-20261104/history.json',import.meta.url),JSON.stringify({passed:true,phases:results},null,2));
  console.log('PASS: histórico nativo das quatro famílias, com gravação e limpeza da amostra');
}finally{reader.close();process.stdin.pause();}
