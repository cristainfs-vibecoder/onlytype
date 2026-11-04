import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { Client } from '../tools/onlyoffice-mcp/node_modules/@modelcontextprotocol/client/dist/index.mjs';
import { StdioClientTransport } from '../tools/onlyoffice-mcp/node_modules/@modelcontextprotocol/client/dist/stdio.mjs';
const documentId=process.argv[2];if(!/^[a-f0-9-]{36}$/.test(documentId||''))throw Error('Informe o id do documento fictício de testes.');
const client=new Client({name:'onlyoffice-live-validation',version:'1.0.0'});
const transport=new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('../tools/onlyoffice-mcp/server.mjs',import.meta.url))],env:{...process.env,ONLYOFFICE_URL:'http://localhost:4351',ONLYOFFICE_DATA:fileURLToPath(new URL('../data',import.meta.url))},stderr:'pipe'});
const actions=[];
const call=async(name,args={})=>{
  const result=await client.callTool({name,arguments:{documentId,...args}},undefined,{timeout:90000});
  assert.notEqual(result.isError,true,JSON.stringify(result));return result.structuredContent;
};
const command=async(name,args)=>{const result=await call(name,{...args,idempotencyKey:randomUUID()});assert.equal(result.execution,'applied',JSON.stringify(result));assert.equal(result.save,'saved',JSON.stringify(result));actions.push({name,...result});return result;};
try{
  await client.connect(transport);const tools=await client.listTools();assert.ok(tools.tools.length>20);
  let read=await call('onlyoffice_read');
  const first=read.blocks[0],text='Documento fictício para validar a API. Ação 🌳.';
  const args={target:first.target,start:0,end:first.text.length,text,idempotencyKey:randomUUID()};
  const replaced=await call('onlyoffice_text_replace',args);assert.equal(replaced.save,'saved');
  const duplicate=await call('onlyoffice_text_replace',args);assert.equal(duplicate.id,replaced.id);
  actions.push({name:'onlyoffice_text_replace',...replaced});
  read=await call('onlyoffice_read');assert.equal(read.blocks[0].text,text);
  const emoji=text.indexOf('🌳');await command('onlyoffice_text_replace',{target:read.blocks[0].target,start:emoji,end:emoji+2,text:'🌲'});
  read=await call('onlyoffice_read');assert.equal(read.blocks[0].text,text.replace('🌳','🌲'));
  await command('onlyoffice_text_insert',{target:read.blocks[0].target,offset:emoji+2,text:' MCP'});
  read=await call('onlyoffice_read');assert.ok(read.blocks[0].text.includes('🌲 MCP'));
  await command('onlyoffice_text_delete',{target:read.blocks[0].target,start:emoji+2,end:emoji+6});
  read=await call('onlyoffice_read');assert.equal(read.blocks[0].text,text.replace('🌳','🌲'));
  await command('onlyoffice_paragraph_insert',{target:read.blocks[0].target,paragraphs:[{text:'Parágrafo temporário do teste MCP.'}]});
  read=await call('onlyoffice_read');const temporary=read.blocks.find(block=>block.text==='Parágrafo temporário do teste MCP.');assert.ok(temporary);
  await command('onlyoffice_paragraph_delete',{target:temporary.target});
  read=await call('onlyoffice_read');const table=read.blocks.filter(block=>block.kind==='table').at(-1);if(table)await command('onlyoffice_table_delete',{target:table.target});
  const final=await call('onlyoffice_read');assert.equal(final.blocks[0].text,text.replace('🌳','🌲'));
  assert.equal(final.blocks[1].text,'Trecho preservado em negrito.');
  await writeFile(new URL('../validation/agent-api-20261104/live-mcp.json',import.meta.url),JSON.stringify({tools:tools.tools.length,actions,finalText:final.blocks[0].text},null,2));
  console.log('PASS: cliente MCP oficial,',tools.tools.length,'ferramentas,',actions.length,'escritas salvas, Unicode e idempotência real');
}finally{await client.close();}
