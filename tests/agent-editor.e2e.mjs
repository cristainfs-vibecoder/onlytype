// Run only against the existing test instance and an explicitly supplied fictitious document.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
const id=process.argv[2];
if(!/^[a-f0-9-]{36}$/.test(id||''))throw Error('Informe o id do DOCX fictício aberto na instância de testes.');
const {secret}=JSON.parse(await readFile(new URL('../data/agent/credentials.json',import.meta.url)));
const base='http://localhost:4351/api/agent/v1', results=[];
async function api(path,body,key){
  const response=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{authorization:`Bearer ${secret}`,'content-type':'application/json',...(key?{'idempotency-key':key}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(80000)});
  const value=await response.json();if(!response.ok)throw Object.assign(Error(value.message),{code:value.error});return value;
}
const query=body=>api(`/documents/${id}/queries`,body);
async function command(body){
  const accepted=await api(`/documents/${id}/commands`,body,randomUUID());
  const done=await api(`/commands/${accepted.id}?wait=true`);
  assert.equal(done.execution,'applied',JSON.stringify(done));assert.equal(done.save,'saved',JSON.stringify(done));
  results.push({type:body.type,...done});console.log(body.type,'applied / saved');return done;
}
const blocks=()=>query({type:'read'});
const styleName='API fictício '+randomUUID().slice(0,6);
let styles=await query({type:'styles'});
await command({type:'style.create',target:styles.collection,style:{name:styleName,type:'paragraph',base:'Normal',changes:{fontSize:14,bold:true}}});
let style=(await query({type:'styles',name:styleName})).style;
await command({type:'style.update',target:style.target,changes:{fontSize:15}});
await command({type:'style.apply',target:(await blocks()).blocks[2].target,name:styleName});
let body=await blocks();
await command({type:'paragraph.insert',target:body.blocks.filter(block=>block.kind==='paragraph').at(-1).target,paragraphs:[{text:'Parágrafo inserido pela API.'}]});
body=await blocks();
const created=await command({type:'table.create',target:body.blocks.filter(block=>block.kind==='paragraph').at(-1).target,rows:2,columns:2,values:[['A','B'],['C','D']]});
const findTable=async()=>(await blocks()).blocks.find(block=>block.target.nativeId===created.result.createdId);
let table=await findTable();
assert.ok(table);
await command({type:'table.set_cell',target:table.target,row:0,column:0,text:'Célula editada'});
table=await findTable();
await command({type:'table.insert_row',target:table.target,index:1});
table=await findTable();
await command({type:'table.insert_column',target:table.target,index:1});
table=await findTable();
let cells=await query({type:'table',target:table.target});assert.equal(cells.rows,3);assert.equal(cells.columns,3);
assert.ok((await query({type:'search',text:'Célula editada'})).results.some(item=>item.target.path.includes('cell')));
await command({type:'table.delete_row',target:table.target,index:1});
table=await findTable();
await command({type:'table.delete_column',target:table.target,index:1});
let first=(await blocks()).blocks[0];
await command({type:'comment.add',target:first.target,start:0,end:5,text:'Comentário fictício.'});
let comment=(await query({type:'comments'})).comments.at(-1);
await command({type:'comment.update',target:comment.target,text:'Comentário atualizado.'});
comment=(await query({type:'comments'})).comments.at(-1);
await command({type:'comment.reply',target:comment.target,text:'Resposta fictícia.'});
comment=(await query({type:'comments'})).comments.at(-1);
await command({type:'comment.resolve',target:comment.target,resolved:true});
comment=(await query({type:'comments'})).comments.at(-1);assert.equal(comment.resolved,true);
await command({type:'comment.delete',target:comment.target});
const characterName='API caractere '+randomUUID().slice(0,6);
styles=await query({type:'styles'});
await command({type:'style.create',target:styles.collection,style:{name:characterName,type:'character',changes:{italic:true}}});
const originalParagraphStyle=(await blocks()).blocks[0].style;
await command({type:'style.apply',target:(await blocks()).blocks[0].target,name:characterName,start:0,end:5});
assert.equal((await blocks()).blocks[0].style,originalParagraphStyle,'Estilo de caractere não pode substituir o estilo de parágrafo');
for(const kind of ['footnote','endnote']){
  first=(await blocks()).blocks[0];
  await command({type:'note.insert',target:first.target,offset:5,kind,text:'Nota fictícia '+kind+'.'});
  let note=(await query({type:'notes',kind})).notes.at(-1);assert.ok(note);
  assert.ok((await query({type:'search',text:'Nota fictícia '+kind})).results.some(item=>item.target.path[0]===kind));
  await command({type:'note.update',target:note.target,text:'Nota atualizada '+kind+'.'});
  note=(await query({type:'notes',kind})).notes.at(-1);assert.ok(note.text.includes('Nota atualizada'));
  await promisify(execFile)('python3',['-c',
    'import sys;from zipfile import ZipFile;from xml.etree import ElementTree as E;ns={"w":"http://schemas.openxmlformats.org/wordprocessingml/2006/main"};z=ZipFile(sys.argv[1]);r=E.fromstring(z.read("word/"+("footnotes.xml" if sys.argv[2]=="footnote" else "endnotes.xml")));texts=["".join(x.itertext()).strip() for x in r if x.find(".//w:t",ns) is not None];assert texts==[sys.argv[3]],texts',
    fileURLToPath(new URL('../validation/agent-api-20261104/fixture.docx',import.meta.url)),kind,'Nota atualizada '+kind+'.']);
  await command({type:'note.delete',target:note.target});
  assert.equal((await query({type:'notes',kind})).notes.length,0);
}
await writeFile(new URL('../validation/agent-api-20261104/expanded-e2e.json',import.meta.url),JSON.stringify(results,null,2));
console.log('PASS',results.length,'operações ampliadas');
