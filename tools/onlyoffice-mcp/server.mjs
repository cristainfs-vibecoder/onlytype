#!/usr/bin/env node
import { layout } from '../../server/paths.mjs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { operations } from '../../shared/agent-contract.mjs';

const origin=new URL(process.env.ONLYOFFICE_URL||layout.bridgeOrigin);
if(!['localhost','127.0.0.1'].includes(origin.hostname)||origin.protocol!=='http:'||origin.username||origin.password)throw Error('The adapter only accepts the local HTTP bridge.');
const data=process.env.ONLYOFFICE_DATA||join(layout.dataRoot);
let secret, ensure=async()=>{};
let mode = {
  instructions: 'Open the returned URL only in the internal browser and wait for the connection.',
  open: 'Open a session for an absolute path. Open the returned URL in the internal browser; editing requires an open editor.',
};
async function api(path,body,idempotencyKey) {
  const credentials=async()=>{secret=JSON.parse(await readFile(join(data,'agent/credentials.json'),'utf8')).secret;};
  if (!secret) await credentials();
  for(let attempt=0;attempt<2;attempt++) {
    let response;
    try {
      response=await fetch(new URL('/api/agent/v1'+path,origin),{
        method:body===undefined?'GET':'POST',headers:{authorization:`Bearer ${secret}`,'content-type':'application/json',...(idempotencyKey?{'idempotency-key':idempotencyKey}:{})},
        ...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(75000),redirect:'error',
      });
    } catch(error) {
      if(attempt===0&&error.cause?.code==='ECONNREFUSED'){await ensure();await credentials();continue;}
      throw Error('The local ONLYOFFICE bridge is unavailable. Open the matching installation and try again.');
    }
    if(response.status===401&&attempt===0){await response.body?.cancel();await ensure();await credentials();continue;}
    const value=await response.json();
    if(!response.ok)throw Error(`${value.error||'HTTP_ERROR'}: ${value.message||'Local API failed.'}`);
    return value;
  }
}
const documentId=z.string().regex(/^[a-f0-9-]{36}$/),commandId=documentId;
const descriptions={
  read:'Read paginated blocks with references and hyperlinks. Use from/limit; offset continues a long paragraph.',
  selection:'Read the current selection in the selected instance.',search:'Find literal text and get references, ranges and hyperlinks crossing each match.',
  styles:'Read styles and their definitions; the returned collection authorizes style creation.',comments:'Read comments and replies with current references.',
  notes:'Read footnotes or endnotes and their paragraphs.',table:'Read cells and paragraphs in the specified table.',
  'text.replace':'Replace only the specified range, inheriting formatting from its start.',
  'text.insert':'Insert text at an offset in the specified paragraph.', 'text.delete':'Delete only the specified range.',
  'link.insert':'Link the specified text range to an HTTP or HTTPS URL, preserving formatting. screenTip is optional.',
  'link.update':'Change a hyperlink URL. Use the full range returned by a read.',
  'link.delete':'Remove a hyperlink, keeping its text and formatting. Use the full range returned by a read.',
  'paragraph.insert':'Insert paragraphs before or after the target.', 'paragraph.delete':'Delete a paragraph without protected objects.',
  'style.apply':'Apply an existing style to the target.', 'style.create':'Create a style using the style editor contract. Requires the collection reference from onlyoffice_styles.',
  'style.update':'Change existing style properties, preserving unspecified properties.',
  'table.create':'Create a rectangular table after or before the target paragraph.', 'table.set_cell':'Replace the plain content of a cell.',
  'table.insert_row':'Insert a row at the specified index.', 'table.insert_column':'Insert a column at the specified index.',
  'table.delete_row':'Delete a row; use table_delete for the last one.', 'table.delete_column':'Delete a column; use table_delete for the last one.',
  'table.delete':'Delete the explicitly specified simple table.',
  'note.insert':'Insert a footnote or endnote and its reference at the specified offset.', 'note.update':'Change note text, preserving its automatic number.',
  'note.delete':'Delete the explicitly specified note and its reference.',
  'comment.add':'Anchor a comment to the specified range.', 'comment.update':'Change the specified comment text.',
  'comment.reply':'Reply to the specified comment.', 'comment.resolve':'Mark or unmark a comment as resolved.', 'comment.delete':'Delete the specified comment.',
};

export function makeServer() {
  const server=new McpServer({name:'onlyoffice-local',version:'1.0.0'},{instructions:
    'Work only on the document identified in this conversation. List documents/instances; never choose the globally latest one. '+mode.instructions+' Read the target before editing and use its full reference. Each write requires a stable idempotencyKey, reused only when retrying the same request. Distinguish execution from save: saved confirms the original. If applied but saving failed, use retry_save; if unknown, never repeat the edit automatically. Protected objects require specific commands.'});
  const register=(name,description,inputSchema,run,readOnly=true)=>server.registerTool(name,{description,inputSchema,annotations:{readOnlyHint:readOnly,openWorldHint:false}},async args=>{
    try {
      const value=await run(args),failed=['rejected','partial','unknown'].includes(value.execution)||value.save==='failed'||Boolean(value.journalError);
      return {...(failed?{isError:true}:{}),content:[{type:'text',text:JSON.stringify(value)}],structuredContent:value};
    }
    catch(error){return {isError:true,content:[{type:'text',text:error.message}]};}
  });
  register('onlyoffice_documents','List local documents and editor instances. Use the document linked to this conversation.',z.object({from:z.number().int().min(0).optional(),limit:z.number().int().min(1).max(50).optional()}).strict(),
    ({from=0,limit=20})=>api(`/documents?from=${from}&limit=${limit}`));
  register('onlyoffice_open_document',mode.open,z.object({path:z.string().startsWith('/').max(4096),mode:z.enum(['auto','editor','builder']).optional()}).strict(),({path,mode})=>api('/documents/open',{path,...(mode?{mode}:{})}),false);
  register('onlyoffice_create_document','Create a new DOCX (blank, or from a DOCX/DOTX template) at an absolute path that does not exist yet, then open it. Never overwrites. If opened is false, the file was created: call onlyoffice_open_document with the returned path instead of creating it again.',z.object({path:z.string().startsWith('/').max(4096),template:z.string().startsWith('/').max(4096).optional(),mode:z.enum(['auto','editor','builder']).optional()}).strict(),args=>api('/documents/create',args),false);
  register('onlyoffice_capabilities','Read available operations and parameters for the document.',z.object({documentId}).strict(),({documentId})=>api(`/documents/${documentId}/capabilities`));
  register('onlyoffice_command_status','Read an operation status; wait waits for completion without repeating the edit.',z.object({commandId,wait:z.boolean().optional()}).strict(),({commandId,wait=false})=>api(`/commands/${commandId}${wait?'?wait=true':''}`));
  register('onlyoffice_retry_save','Retry only saving an edit that was already applied.',z.object({commandId}).strict(),async({commandId})=>{await api(`/commands/${commandId}/save`,{});return api(`/commands/${commandId}?wait=true`);},false);
  for(const [type,{schema,mode}]of Object.entries(operations)) {
    if(type==='diagnostics')continue;
    const {type:_type,...properties}=schema.properties;
    const inputSchema=z.fromJSONSchema({...schema,properties:{documentId:{type:'string',pattern:'^[a-f0-9-]{36}$'},...properties,
      ...(mode==='command'?{idempotencyKey:{type:'string',pattern:'^[A-Za-z0-9_.:-]{8,128}$'}}:{})},required:['documentId',...schema.required.filter(key=>key!=='type'),...(mode==='command'?['idempotencyKey']:[])]});
    register('onlyoffice_'+type.replaceAll('.','_'),descriptions[type],inputSchema,async({documentId,idempotencyKey,...args})=>{
      const value=await api(`/documents/${documentId}/${mode==='query'?'queries':'commands'}`,{type,...args},idempotencyKey);
      return mode==='query'?value:api(`/commands/${value.id}?wait=true`);
    },mode==='query');
  }
  return server;
}
export async function startMcp(options={}) {
  mode=options.mode||mode; ensure=options.ensure||ensure;
  await ensure();
  return serveStdio(makeServer,{onerror:error=>process.stderr.write(`ONLYOFFICE MCP: ${error.message}\n`)});
}
if(process.argv[1]===fileURLToPath(import.meta.url)) await startMcp();
