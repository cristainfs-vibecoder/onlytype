export const AGENT_GUID = 'asc.{B0630658-4F4E-4DAA-B424-2926DD310A70}';
export const MAX_RESPONSE = 98304;
const string = { type: 'string', maxLength: 24000 };
const text = { ...string, minLength: 1 };
// With the Unicode flag, a valid surrogate pair is one code point.
const unpairedSurrogate = /[\uD800-\uDFFF]/u;
const integer = { type: 'integer', minimum: 0, maximum: 1000000 };
const object = { type: 'object' };
const target = { type: 'object', additionalProperties: false, required: ['epoch', 'path', 'fingerprint'], properties: {
  epoch: text, path: { type: 'array', maxItems: 12, items: { anyOf: [integer, text] } }, fingerprint: { type: 'string', pattern: '^[a-f0-9]{64}$' }, nativeId: string,
} };
const properties = { target, text: string, name: text, offset: integer, start: integer, end: integer,
  from: integer, limit: { type: 'integer', minimum: 1, maximum: 50 }, editorId: text,
  position: { enum: ['before', 'after'] }, index: integer, row: integer, column: integer,
  rows: { type: 'integer', minimum: 1, maximum: 100 }, columns: { type: 'integer', minimum: 1, maximum: 30 },
  values: { type: 'array', maxItems: 100, items: { type: 'array', maxItems: 30, items: string } },
  url: { ...text, maxLength: 2083, pattern: '^[Hh][Tt][Tt][Pp][Ss]?://(?![/?#])[^\\s\\x00-\\x1f\\x7f\\\\]+(?![\\s\\S])' },
  screenTip: { ...string, maxLength: 255, pattern: '^[^\\x00-\\x1f\\x7f]*(?![\\s\\S])' },
  author: { ...text, maxLength: 128 }, resolved: { type: 'boolean' }, changes: object,
  kind: { enum: ['footnote', 'endnote'] }, style: object,
  paragraphs: { type: 'array', minItems: 1, maxItems: 100, items: { type: 'object', additionalProperties: false, required: ['text'], properties: { text: string, style: text } } },
};
const definitions = [
  ['read','query',[],['from','limit','target','offset']], ['selection','query',[],[]],
  ['search','query',['text'],['limit','from','offset','target']], ['styles','query',[],['name','from','limit']],
  ['comments','query',[],['from','limit']], ['notes','query',[],['kind','from','limit']],
  ['table','query',['target'],['from','limit','column']], ['diagnostics','query',[],[]],
  ['text.replace','command',['target','start','end','text'],[]], ['text.insert','command',['target','offset','text'],[]],
  ['text.delete','command',['target','start','end'],[]],
  ['link.insert','command',['target','start','end','url'],['screenTip']],
  ['link.update','command',['target','start','end','url'],[]],
  ['link.delete','command',['target','start','end'],[]],
  ['paragraph.insert','command',['target','paragraphs'],['position']], ['paragraph.delete','command',['target'],[]],
  ['style.apply','command',['target','name'],['start','end']], ['style.create','command',['target','style'],[]],
  ['style.update','command',['target','changes'],[]],
  ['table.create','command',['target','rows','columns'],['values','name','position']],
  ['table.set_cell','command',['target','row','column','text'],[]],
  ...['insert_row','insert_column','delete_row','delete_column'].map(action => ['table.'+action,'command',['target','index'],[]]),
  ['table.delete','command',['target'],[]],
  ['note.insert','command',['target','offset','kind','text'],[]], ['note.update','command',['target','text'],[]], ['note.delete','command',['target'],[]],
  ['comment.add','command',['target','start','end','text'],['author']], ['comment.update','command',['target','text'],[]],
  ['comment.reply','command',['target','text'],['author']], ['comment.resolve','command',['target','resolved'],[]], ['comment.delete','command',['target'],[]],
];
export const operations = Object.fromEntries(definitions.map(([type, mode, required, optional]) => [type, {
  mode, schema: { type: 'object', additionalProperties: false, required: ['type',...required], properties: {
    type: { const: type }, editorId: text, ...Object.fromEntries([...required,...optional].map(key => [key,properties[key]])),
  } },
}]));
export function validateSchema(value, schema, path = 'pedido') {
  const invalid = () => { throw Object.assign(new Error(`Valor inválido em ${path}.`), { code: 'INVALID_ARGUMENT', status: 400 }); };
  if (schema.anyOf) {
    if (!schema.anyOf.some(item => { try { validateSchema(value,item,path); return true; } catch { return false; } })) invalid();
    return;
  }
  if ('const' in schema && value !== schema.const || schema.enum && !schema.enum.includes(value)) invalid();
  if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) invalid();
    if ((schema.required || []).some(key => !Object.hasOwn(value,key))) invalid();
    for (const [key,item] of Object.entries(value)) {
      if (['__proto__','constructor','prototype'].includes(key)) invalid();
      if (schema.properties?.[key]) validateSchema(item,schema.properties[key],`${path}.${key}`);
      else if (schema.additionalProperties === false) invalid();
      else if (item && typeof item === 'object') validateSchema(item,Array.isArray(item) ? {type:'array',items:{}} : {type:'object'},`${path}.${key}`);
    }
  }
  if (schema.type === 'array') {
    if (!Array.isArray(value) || value.length < (schema.minItems || 0) || value.length > (schema.maxItems ?? 10000)) invalid();
    value.forEach((item,i) => validateSchema(item,schema.items || {},`${path}[${i}]`));
  }
  if (schema.type === 'string' && (typeof value !== 'string' || value.length < (schema.minLength || 0) || value.length > (schema.maxLength ?? 24000) || schema.pattern && !new RegExp(schema.pattern).test(value))) invalid();
  if (schema.type === 'integer' && (!Number.isInteger(value) || value < (schema.minimum ?? 0) || value > (schema.maximum ?? 1000000))) invalid();
  if (schema.type === 'boolean' && typeof value !== 'boolean') invalid();
}
export function validateRequest(value, mode) {
  const entry = value && Object.hasOwn(operations,value.type) ? operations[value.type] : undefined;
  if (!entry || mode && entry.mode !== mode) throw Object.assign(new Error('Operação não suportada.'), { code: 'UNSUPPORTED_OPERATION', status: 400 });
  validateSchema(value,entry.schema);
  if (value.start !== undefined && value.end !== undefined && value.end < value.start) throw Object.assign(new Error('Intervalo inválido.'), { code: 'INVALID_RANGE', status: 400 });
  if(value.type==='style.apply'&&(value.start===undefined)!==(value.end===undefined))throw Object.assign(new Error('Informe início e fim do intervalo.'),{code:'INVALID_RANGE',status:400});
  if (value.type.startsWith('link.')) {
    if(value.screenTip!==undefined&&unpairedSurrogate.test(value.screenTip))throw Object.assign(Error('Texto da dica inválido.'),{code:'INVALID_ARGUMENT',status:400});
    if (value.start === value.end) throw Object.assign(Error('Informe um intervalo não vazio.'),{code:'INVALID_RANGE',status:400});
    if (value.url !== undefined) {
      try {
        if (unpairedSurrogate.test(value.url)) throw Error();
        new URL(value.url);
      }
      catch { throw Object.assign(Error('URL HTTP ou HTTPS inválida.'),{code:'INVALID_ARGUMENT',status:400}); }
    }
  }
  return value;
}
export function validateReceipt(value) {
  validateSchema(value,{type:'object',additionalProperties:false,required:['id'],properties:{
    id:{type:'string',pattern:'^[a-f0-9-]{36}$'},
    execution:{enum:['applied','partial','rejected','unknown']},save:{enum:['saved','failed']},
    targetVersion:integer,result:object,error:{type:'object',additionalProperties:false,required:['code','message'],properties:{code:{type:'string',maxLength:80},message:{type:'string',maxLength:1000}}},
  }});
  if(!Object.hasOwn(value,'result')&&!value.error&&!value.execution&&!value.save)throw Object.assign(Error('Resposta vazia.'),{code:'INVALID_ARGUMENT',status:400});
  return value;
}

export const EDITOR_ONLY = ['selection', 'diagnostics'];
export function nativeEntry(type) {
  if (['style.create', 'style.update'].includes(type)) return 'agentNativeStyle';
  if (['read', 'selection', 'search', 'styles', 'comments', 'notes', 'table', 'diagnostics'].includes(type)) return 'agentNativeQuery';
  return /^(table|note|comment)\./.test(type) ? 'agentNativeObjects' : 'agentNativeText';
}
