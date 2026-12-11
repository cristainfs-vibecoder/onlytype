import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createDesktopBridge } from '../desktop/agent-bridge.mjs';


import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles('tools/onlyoffice-mcp/node_modules');
describe('agent-mcp', { skip }, async () => {
const { Client } = await import('../tools/onlyoffice-mcp/node_modules/@modelcontextprotocol/client/dist/index.mjs');
const { StdioClientTransport } = await import('../tools/onlyoffice-mcp/node_modules/@modelcontextprotocol/client/dist/stdio.mjs');

test('MCP lists a strict writable create tool with absolute paths and supported modes',async t=>{
  const transport=new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('../tools/onlyoffice-mcp/server.mjs',import.meta.url))],
    env:{...process.env,ONLYOFFICE_URL:'http://127.0.0.1:47617'},stderr:'pipe'});
  const client=new Client({name:'onlyoffice-create-schema-test',version:'1.0.0'});t.after(()=>client.close());await client.connect(transport);
  const catalog=await client.listTools();
  const create=catalog.tools.find(tool=>tool.name==='onlyoffice_create_document');assert.ok(create);
  assert.match(create.description,/opened.*false.*onlyoffice_open_document/);
  assert.equal(create.annotations.readOnlyHint,false);assert.equal(create.inputSchema.additionalProperties,false);
  assert.deepEqual(create.inputSchema.required,['path']);
  assert.deepEqual(Object.keys(create.inputSchema.properties).sort(),['mode','path','template']);
  assert.equal(create.inputSchema.properties.path.type,'string');assert.equal(create.inputSchema.properties.template.type,'string');
  assert.deepEqual(create.inputSchema.properties.mode.enum,['auto','editor','builder']);
  for(const value of ['path','template'])assert.match(create.inputSchema.properties[value].pattern,/\//);
});

test('official MCP client discovers typed tools and reads local metadata through the authenticated API',async context=>{
  const root=await mkdtemp(join(tmpdir(),'onlyoffice-agent-mcp-'));
  context.after(()=>rm(root,{recursive:true,force:true}));
  const data=join(root,'data');await mkdir(join(data,'agent'),{recursive:true});
  await writeFile(join(data,'agent/desktop-secret.json'),JSON.stringify({secret:'a'.repeat(64)}));
  const config={data,port:0,origin:'http://127.0.0.1:0',app:'/fixture.app',idle:60000};
  const app=await createDesktopBridge(config,{openFile:async()=>{throw Error('Unexpected app launch');}});
  context.after(()=>app.close());await app.listen();
  config.port=app.server.address().port;config.origin=`http://127.0.0.1:${config.port}`;
  const path=join(root,'mcp-ficticio.docx');await writeFile(path,'Fictitious document metadata fixture.');
  const attached=await app.agent.attach(path),session={id:attached.documentId};
  await app.agent.disconnect(attached.editorId);
  const transport=new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('../tools/onlyoffice-mcp/server.mjs',import.meta.url))],
    env:{...process.env,ONLYOFFICE_URL:config.origin,ONLYOFFICE_DATA:join(root,'data')},stderr:'pipe'});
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
  const created=await client.callTool({name:'onlyoffice_create_document',arguments:{path:join(root,'created.docx'),template:path,mode:'editor'}});
  assert.equal(created.isError,undefined);assert.equal(created.structuredContent.created,true);assert.equal(created.structuredContent.opened,false);
  assert.equal(created.structuredContent.path,join(await realpath(root),'created.docx'));assert.equal(created.structuredContent.error.code,'INTERNAL');
  const editor=await app.agent.attach(path);
  const job=await app.agent.submit(session.id,{type:'text.insert',target:{epoch:editor.epoch,path:[0],fingerprint:'a'.repeat(64)},offset:0,text:'X'},'mcp-rejected-result');
  await app.agent.receipt(editor.editorId,{id:job.id,execution:'rejected',error:{code:'STALE_TARGET',message:'O alvo mudou.'}});
  const rejected=await client.callTool({name:'onlyoffice_command_status',arguments:{commandId:job.id}});
  assert.equal(rejected.isError,true);assert.equal(rejected.structuredContent.execution,'rejected');
});

});
