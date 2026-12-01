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
if(!['localhost','127.0.0.1'].includes(origin.hostname)||origin.protocol!=='http:'||origin.username||origin.password)throw Error('O adaptador aceita somente a ponte HTTP local.');
const data=process.env.ONLYOFFICE_DATA||join(layout.dataRoot);
let secret, ensure=async()=>{};
let mode = {
  instructions: 'Abra a URL retornada somente no navegador interno e aguarde a conexão.',
  open: 'Abrir a sessão de um caminho absoluto. Abra a URL retornada no navegador interno; não edita com o editor fechado.',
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
      throw Error('A ponte local do ONLYOFFICE não está disponível. Abra a instalação correspondente e tente novamente.');
    }
    if(response.status===401&&attempt===0){await response.body?.cancel();await ensure();await credentials();continue;}
    const value=await response.json();
    if(!response.ok)throw Error(`${value.error||'HTTP_ERROR'}: ${value.message||'Falha na API local.'}`);
    return value;
  }
}
const documentId=z.string().regex(/^[a-f0-9-]{36}$/),commandId=documentId;
const descriptions={
  read:'Ler blocos paginados com referências e hiperlinks. Use from/limit; offset permite continuar um parágrafo longo.',
  selection:'Consultar a seleção atual da instância escolhida.',search:'Buscar texto literal e obter referências, intervalos e hiperlinks que cruzam cada ocorrência.',
  styles:'Consultar estilos e suas definições; a coleção retornada autoriza a criação de um estilo.',comments:'Ler comentários e respostas com referências atualizadas.',
  notes:'Ler notas de rodapé ou de fim e seus parágrafos.',table:'Ler células e parágrafos da tabela indicada.',
  'text.replace':'Substituir apenas o intervalo indicado, herdando o formato de seu início.',
  'text.insert':'Inserir texto em um offset do parágrafo indicado.', 'text.delete':'Excluir somente o intervalo indicado.',
  'link.insert':'Vincular o intervalo de texto indicado a uma URL HTTP ou HTTPS, preservando a formatação. screenTip é opcional.',
  'link.update':'Alterar a URL de um hiperlink. Use o intervalo inteiro retornado na leitura.',
  'link.delete':'Retirar o hiperlink e manter seu texto e formatação. Use o intervalo inteiro retornado na leitura.',
  'paragraph.insert':'Inserir parágrafos antes ou depois do alvo.', 'paragraph.delete':'Excluir um parágrafo sem objetos protegidos.',
  'style.apply':'Aplicar um estilo existente ao alvo.', 'style.create':'Criar um estilo com o contrato do editor de estilos. Exige a referência collection de onlyoffice_styles.',
  'style.update':'Alterar as propriedades de um estilo existente, preservando as não informadas.',
  'table.create':'Criar uma tabela retangular depois ou antes do parágrafo alvo.', 'table.set_cell':'Substituir o conteúdo simples de uma célula.',
  'table.insert_row':'Inserir uma linha no índice informado.', 'table.insert_column':'Inserir uma coluna no índice informado.',
  'table.delete_row':'Excluir uma linha; para a última, use table_delete.', 'table.delete_column':'Excluir uma coluna; para a última, use table_delete.',
  'table.delete':'Excluir a tabela simples explicitamente indicada.',
  'note.insert':'Inserir uma nota de rodapé ou fim e sua chamada no offset indicado.', 'note.update':'Alterar o texto da nota preservando seu número automático.',
  'note.delete':'Excluir a nota explicitamente indicada e sua chamada.',
  'comment.add':'Ancorar um comentário no intervalo indicado.', 'comment.update':'Alterar o texto do comentário indicado.',
  'comment.reply':'Responder ao comentário indicado.', 'comment.resolve':'Marcar ou desmarcar o comentário como resolvido.', 'comment.delete':'Excluir o comentário indicado.',
};

export function makeServer() {
  const server=new McpServer({name:'onlyoffice-local',version:'1.0.0'},{instructions:
    'Atue apenas no documento identificado nesta conversa. Liste documentos/instâncias; nunca escolha o último global. '+mode.instructions+' Leia o alvo antes de editar e use sua referência íntegra. Cada escrita exige uma idempotencyKey estável, reutilizada apenas ao repetir o mesmo pedido. Diferencie execution de save: saved confirma o original. Se applied com gravação falha, use retry_save; se unknown, nunca repita a edição automaticamente. Objetos protegidos exigem comandos próprios.'});
  const register=(name,description,inputSchema,run,readOnly=true)=>server.registerTool(name,{description,inputSchema,annotations:{readOnlyHint:readOnly,openWorldHint:false}},async args=>{
    try {
      const value=await run(args),failed=['rejected','partial','unknown'].includes(value.execution)||value.save==='failed'||Boolean(value.journalError);
      return {...(failed?{isError:true}:{}),content:[{type:'text',text:JSON.stringify(value)}],structuredContent:value};
    }
    catch(error){return {isError:true,content:[{type:'text',text:error.message}]};}
  });
  register('onlyoffice_documents','Listar documentos e instâncias do editor local. Use o documento vinculado à conversa.',z.object({from:z.number().int().min(0).optional(),limit:z.number().int().min(1).max(50).optional()}).strict(),
    ({from=0,limit=20})=>api(`/documents?from=${from}&limit=${limit}`));
  register('onlyoffice_open_document',mode.open,z.object({path:z.string().startsWith('/').max(4096),mode:z.enum(['auto','editor','builder']).optional()}).strict(),({path,mode})=>api('/documents/open',{path,...(mode?{mode}:{})}),false);
  register('onlyoffice_capabilities','Consultar operações e parâmetros disponíveis para o documento.',z.object({documentId}).strict(),({documentId})=>api(`/documents/${documentId}/capabilities`));
  register('onlyoffice_command_status','Consultar uma operação; wait aguarda sua conclusão sem repetir a edição.',z.object({commandId,wait:z.boolean().optional()}).strict(),({commandId,wait=false})=>api(`/commands/${commandId}${wait?'?wait=true':''}`));
  register('onlyoffice_retry_save','Retomar somente a gravação de uma edição já aplicada.',z.object({commandId}).strict(),async({commandId})=>{await api(`/commands/${commandId}/save`,{});return api(`/commands/${commandId}?wait=true`);},false);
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
