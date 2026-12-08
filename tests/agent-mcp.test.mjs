import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.mjs';
import { docx } from './helpers.mjs';


import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles('tools/onlyoffice-mcp/node_modules', 'bin/onlyoffice-files');
describe('agent-mcp', { skip }, async () => {
const { Client } = await import('../tools/onlyoffice-mcp/node_modules/@modelcontextprotocol/client/dist/index.mjs');
const { StdioClientTransport } = await import('../tools/onlyoffice-mcp/node_modules/@modelcontextprotocol/client/dist/stdio.mjs');

test('official MCP client discovers typed tools and reads local metadata through the authenticated API',async context=>{
  const root=await mkdtemp(join(tmpdir(),'onlyoffice-agent-mcp-'));
  context.after(()=>rm(root,{recursive:true,force:true}));
  const app=await createApp({root:join(root,'data'),jwtSecret:'engine',secret:'browser'});await app.listen(0);
  context.after(async()=>{app.agent.close();app.server.closeAllConnections();await new Promise(resolve=>app.server.close(resolve));});
  const path=await docx(root,'mcp-ficticio.docx','Teste fictício MCP.');
  const session=await app.store.open(path);
  const transport=new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('../tools/onlyoffice-mcp/server.mjs',import.meta.url))],
    env:{...process.env,ONLYOFFICE_URL:app.origin,ONLYOFFICE_DATA:join(root,'data')},stderr:'pipe'});
  const client=new Client({name:'onlyoffice-integration-test',version:'1.0.0'});
  context.after(()=>client.close());
  await client.connect(transport);
  const catalog=await client.listTools();
  assert.ok(catalog.tools.some(tool=>tool.name==='onlyoffice_note_insert'));
  assert.ok(catalog.tools.some(tool=>tool.name==='onlyoffice_table_insert_column'));
  for(const action of ['insert','update','delete']) {
    const tool=catalog.tools.find(tool=>tool.name==='onlyoffice_link_'+action);
    assert.equal(tool.annotations.readOnlyHint,false);
    assert.deepEqual(tool.inputSchema.required.sort(),
      ['documentId','target','start','end','idempotencyKey',...(action==='delete'?[]:['url'])].sort());
  }
  const listed=await client.callTool({name:'onlyoffice_documents',arguments:{}});
  assert.equal(listed.isError,undefined);
  assert.equal(listed.structuredContent.documents[0].id,session.id);
  const offline=await client.callTool({name:'onlyoffice_read',arguments:{documentId:session.id}});
  assert.equal(offline.isError,true);
  assert.match(offline.content[0].text,/EDITOR_OFFLINE/);
  const healthy=await client.callTool({name:'onlyoffice_documents',arguments:{}});
  assert.equal(healthy.structuredContent.documents[0].id,session.id);
  const editor=app.agent.bootstrap(session,app.origin,'http://127.0.0.1');app.agent.connect(editor.editorId,editor.token,()=>{});
  const job=await app.agent.submit(session.id,{type:'text.insert',target:{epoch:editor.epoch,path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'X'},'mcp-rejected-result');
  await app.agent.result(editor.editorId,editor.token,{id:job.id,execution:'rejected',error:{code:'STALE_TARGET',message:'O alvo mudou.'}});
  const rejected=await client.callTool({name:'onlyoffice_command_status',arguments:{commandId:job.id}});
  assert.equal(rejected.isError,true);assert.equal(rejected.structuredContent.execution,'rejected');
});

});
