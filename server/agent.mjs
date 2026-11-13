import { mkdir, readdir, chmod } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { atomicWrite, failure, readJSON } from './files.mjs';
import { sameSecret } from './security.mjs';
import { operations, validateRequest, validateReceipt, MAX_RESPONSE, AGENT_GUID } from '../shared/agent-contract.mjs';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const safeError = error => ({ code: String(error?.code || 'EXECUTION_FAILED').slice(0,80), message: String(error?.message || 'Falha na operação.').slice(0,1000) });
const finished = job => ['rejected','unknown'].includes(job.execution) || ['saved','failed'].includes(job.save);

export class AgentService {
  constructor({ root, store }) {
    this.root = root; this.store = store;
    this.editors = new Map(); this.jobs = new Map(); this.keys = new Map(); this.queries = new Map();
    this.waiters = new Map(); this.timers = new Map();
    this.expiredQueries = new Map();
    this.writes = new Set();
    this.writeQueues = new Map();
  }
  async init() {
    await mkdir(join(this.root,'commands'), { recursive: true, mode: 0o700 });
    const path = join(this.root,'credentials.json');
    try { this.secret = (await readJSON(path)).secret; }
    catch (error) { if (error.code !== 'ENOENT') throw error; this.secret = randomBytes(32).toString('hex'); await atomicWrite(path,JSON.stringify({secret:this.secret})); }
    if (typeof this.secret !== 'string' || this.secret.length < 32) throw Error('Credencial da API local inválida.');
    await chmod(path,0o600);
    for (const name of await readdir(join(this.root,'commands'))) {
      if (!/^[a-f0-9-]{36}\.json$/.test(name)) continue;
      const job = await readJSON(join(this.root,'commands',name));
      if (name !== job.id+'.json' || !job.documentId || !job.key || !job.argumentHash) throw Error('Registro de automação inválido; dados preservados.');
      const beforeRecovery = JSON.stringify(job);
      if (job.execution === 'pending') { job.execution = 'unknown'; job.error = safeError({code:'INTERRUPTED',message:'A execução foi interrompida. Ela não será repetida automaticamente.'}); }
      if (job.save === 'pending') job.save = 'failed';
      const session=this.store.sessions.get(job.documentId);
      if(session&&session.key===job.key&&['applied','partial'].includes(job.execution)&&session.committed>=job.targetVersion&&!session.error&&!session.conflicted&&!session.stage){
        job.save='saved';delete job.saveError;if(job.executionError)job.error=job.executionError;else delete job.error;
      }
      this.jobs.set(job.id,job); this.keys.set(job.documentId+':'+job.idempotencyKey,job.id);
      if (JSON.stringify(job) !== beforeRecovery) await this.persist(job);
    }
  }
  authorize(request, origin) {
    if (request.headers.host !== new URL(origin).host || request.headers.origin && request.headers.origin !== origin || request.headers['sec-fetch-site'] === 'cross-site') throw failure('FORBIDDEN','Esta API aceita somente clientes locais.',403);
    if (!sameSecret(request.headers.authorization?.replace(/^Bearer\s+/i,''),this.secret)) throw failure('UNAUTHORIZED','Credencial da API local ausente ou inválida.',401);
  }
  documents(origin) {
    return [...this.store.sessions.values()].filter(session=>!session.closed || this.store.status(session.id).pending).map(session => ({
      id:session.id, title:this.store.status(session.id).title, url:`${origin}/?document=${session.id}`,
      ...this.store.status(session.id), editors:[...this.editors.values()].filter(editor => editor.documentId === session.id && editor.key === session.key && editor.send).map(editor => ({id:editor.editorId,epoch:editor.epoch})),
    }));
  }
  capabilities(documentId) {
    const session=this.store.get(documentId);
    const connected=[...this.editors.values()].filter(editor=>editor.documentId===documentId&&editor.key===session.key&&editor.send);
    const available=new Set(connected.flatMap(editor=>editor.capabilities));
    return {documentId,editors:connected.map(editor=>({id:editor.editorId,epoch:editor.epoch,capabilities:editor.capabilities})),
      operations:Object.fromEntries(Object.entries(operations).filter(([name])=>available.has(name)))};
  }
  bootstrap(session, hostOrigin, engineOrigin) {
    const editor = {editorId:randomUUID(),epoch:randomUUID(),nonce:randomBytes(32).toString('hex'),token:randomBytes(32).toString('hex'),documentId:session.id,key:session.key,hostOrigin,engineOrigin,capabilities:Object.keys(operations)};
    this.editors.set(editor.editorId,editor);
    const bootstrap={...editor};
    // A configuration request can be abandoned before the page opens its SSE.
    editor.bootstrapTimer=setTimeout(()=>this.disconnect(editor.editorId),180000);
    editor.bootstrapTimer.unref();
    return bootstrap;
  }
  editor(id, token) {
    const editor = this.editors.get(id);
    if (!editor || token !== undefined && !sameSecret(token,editor.token)) throw failure('STALE_EXECUTOR','Conexão de automação inválida.',403);
    if (this.store.get(editor.documentId).key !== editor.key) throw failure('STALE_EXECUTOR','A sessão do documento mudou. Reabra o editor.',409);
    return editor;
  }
  connect(id, token, send) {
    const editor = this.editor(id,token);
    if (editor.send) throw failure('EXECUTOR_CONNECTED','Esta instância já está conectada.',409);
    if (editor.retired) throw failure('STALE_EXECUTOR','A conexão foi encerrada. Reabra o documento para reconectar.',409);
    clearTimeout(editor.bootstrapTimer); delete editor.bootstrapTimer;
    editor.send = send;
    return () => this.disconnect(id);
  }
  disconnect(id) {
    const editor = this.editors.get(id);
    if (!editor) return;
    clearTimeout(editor.bootstrapTimer); this.editors.delete(id);
    editor.send = null; editor.retired = true;
    for (const query of this.queries.values()) if (query.editorId === id) query.reject(failure('EDITOR_OFFLINE','O editor desconectou.',409));
    return Promise.all([...this.jobs.values()].filter(job=>job.editorId===id&&!finished(job)).map(job=>this.expire(job,'EDITOR_OFFLINE').catch(()=>{})));
  }
  select(documentId, editorId) {
    const session = this.store.get(documentId);
    const candidates = [...this.editors.values()].filter(editor => editor.documentId === documentId && editor.key === session.key && editor.send);
    if (!candidates.length) throw failure('EDITOR_OFFLINE','Abra o documento no navegador interno para conectar a API.',409);
    if (!editorId && candidates.length > 1) throw failure('AMBIGUOUS_EDITOR','Há mais de uma aba. Informe editorId.',409);
    const editor = candidates.find(item => !editorId || item.editorId === editorId);
    if (!editor) throw failure('EDITOR_OFFLINE','A instância escolhida não está conectada.',409);
    return editor;
  }
  assertCapability(editor, type) {
    if (!editor.capabilities.includes(type)) throw failure('UNSUPPORTED_OPERATION','Esta operação não está disponível nesta versão do editor.',409);
  }
  async query(documentId, request) {
    validateRequest(request,'query');
    const editor = this.select(documentId,request.editorId);
    this.assertCapability(editor,request.type);
    if (request.target && request.target.epoch !== editor.epoch) throw failure('STALE_TARGET','Leia o alvo novamente nesta instância.',409);
    const id = randomUUID(), deadline = Date.now()+15000;
    return new Promise((resolve,reject) => {
      const cleanup = () => { clearTimeout(timer); this.queries.delete(id); };
      const timer = setTimeout(() => {
        this.expiredQueries.set(id,{editorId:editor.editorId,until:Date.now()+30000});
        if(this.expiredQueries.size>256)this.expiredQueries.delete(this.expiredQueries.keys().next().value);
        cleanup(); reject(failure('EDITOR_TIMEOUT','O editor não respondeu à consulta.',504));
      },15000);
      timer.unref();
      this.queries.set(id,{editorId:editor.editorId,resolve:value=>{cleanup();resolve(value);},reject:error=>{cleanup();reject(error);}});
      try { editor.send({kind:'query',id,request,epoch:editor.epoch,deadline}); }
      catch (error) { cleanup(); reject(error); }
    });
  }
  async submit(documentId, request, idempotencyKey) {
    validateRequest(request,'command');
    if (typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9_.:-]{8,128}$/.test(idempotencyKey)) throw failure('IDEMPOTENCY_KEY','Informe Idempotency-Key com 8 a 128 caracteres.',400);
    const key = documentId+':'+idempotencyKey;
    const previous = this.jobs.get(this.keys.get(key));
    const argumentHash = digest(request);
    if (previous) {
      if (previous.argumentHash !== argumentHash || this.store.get(documentId).key !== previous.key) throw failure('IDEMPOTENCY_CONFLICT','Esta chave já pertence a outro pedido ou geração do documento.',409);
      return this.command(previous.id);
    }
    const editor = this.select(documentId,request.editorId);
    this.assertCapability(editor,request.type);
    if (request.target.epoch !== editor.epoch) throw failure('STALE_TARGET','Leia o alvo novamente nesta instância.',409);
    const active = [...this.jobs.values()].find(job => job.documentId === documentId && job.key === editor.key && (!finished(job) || job.execution === 'unknown'));
    if (active) throw failure(active.execution === 'unknown' ? 'EXECUTION_UNKNOWN' : 'DOCUMENT_BUSY',active.execution === 'unknown' ? 'Há uma execução indeterminada. Feche e reabra o documento antes de continuar.' : 'Aguarde a operação em andamento.',409);
    const job = {id:randomUUID(),documentId,key:editor.key,editorId:editor.editorId,epoch:editor.epoch,idempotencyKey,argumentHash,type:request.type,execution:'pending',save:'not_requested',createdAt:new Date().toISOString(),deadline:Date.now()+30000};
    // Reserve synchronously, before the first await: simultaneous retries must
    // see the same operation and must never dispatch two mutations.
    this.jobs.set(job.id,job); this.keys.set(key,job.id);
    try { await this.persist(job); }
    catch (error) { this.jobs.delete(job.id); this.keys.delete(key); throw error; }
    this.arm(job);
    try { editor.send({kind:'command',id:job.id,request,epoch:editor.epoch,deadline:job.deadline}); }
    catch { await this.expire(job,'EDITOR_OFFLINE'); }
    return this.command(job.id);
  }
  command(id) {
    const job = this.jobs.get(id);
    if (!job) throw failure('NOT_FOUND','Operação não encontrada.',404);
    return {id:job.id,documentId:job.documentId,editorId:job.editorId,execution:job.execution,save:job.save,...(job.targetVersion !== undefined ? {targetVersion:job.targetVersion}:{}),...(job.error ? {error:job.error}:{}),...(job.result ? {result:job.result}:{}),...(job.journalError?{journalError:job.journalError}:{})};
  }
  persist(job) {
    const {journalError:_transient,...snapshot}=job;
    const bytes=JSON.stringify(snapshot),previous=this.writeQueues.get(job.id)||Promise.resolve();
    const write=previous.catch(()=>{}).then(()=>atomicWrite(join(this.root,'commands',job.id+'.json'),bytes)).then(()=>{delete job.journalError;},error=>{job.journalError=String(error.code||'JOURNAL_FAILED').slice(0,80);throw error;});
    this.writeQueues.set(job.id,write);this.writes.add(write);
    write.finally(()=>{this.writes.delete(write);if(this.writeQueues.get(job.id)===write)this.writeQueues.delete(job.id);}).catch(()=>{});
    return write;
  }
  arm(job, milliseconds=35000) {
    clearTimeout(this.timers.get(job.id));
    const timer = setTimeout(() => this.expire(job,'EDITOR_TIMEOUT').catch(()=>{}),milliseconds);
    timer.unref(); this.timers.set(job.id,timer);
  }
  notify(job) {
    if (!finished(job)) return;
    clearTimeout(this.timers.get(job.id)); this.timers.delete(job.id);
    for (const resolve of this.waiters.get(job.id) || []) resolve(this.command(job.id));
    this.waiters.delete(job.id);
  }
  async expire(job, code) {
    if (finished(job)) return;
    if (job.execution === 'pending') job.execution='unknown';
    else job.save='failed';
    job.error=safeError({code,message:'A confirmação foi interrompida. A edição não será repetida automaticamente.'});
    await this.persist(job); this.notify(job);
  }
  async result(editorId, token, message) {
    validateReceipt(message);
    const editor = this.editor(editorId,token);
    const expired=this.expiredQueries.get(message.id);
    if(expired){
      if(expired.until<Date.now())this.expiredQueries.delete(message.id);
      else if(expired.editorId===editorId)return;
    }
    const query = this.queries.get(message.id);
    if (query) {
      if (query.editorId !== editorId) throw failure('STALE_EXECUTOR','Resposta de outra instância.',409);
      if (message.error) query.reject(failure(message.error.code || 'QUERY_FAILED',safeError(message.error).message,409));
      else if (!Object.hasOwn(message,'result')) throw failure('INVALID_ARGUMENT','A consulta exige um resultado ou erro.',400);
      else if (Buffer.byteLength(JSON.stringify(message.result)) > MAX_RESPONSE) query.reject(failure('RESULT_SIZE','Reduza o intervalo da consulta.',413));
      else query.resolve(message.result);
      return;
    }
    const job = this.jobs.get(message.id);
    if (!job || job.editorId !== editorId || job.key !== editor.key || job.execution === 'unknown' || !editor.send) throw failure('STALE_EXECUTOR','Resposta antiga ou de outra instância.',409);
    if (message.execution) {
      if (job.execution !== 'pending' || !['applied','partial','rejected','unknown'].includes(message.execution)) throw failure('RESULT_STATE','Transição de execução inválida.',409);
      if (['applied','partial'].includes(message.execution) && (!Number.isInteger(message.targetVersion) || message.targetVersion < 1 || message.targetVersion > this.store.get(job.documentId).version)) throw failure('RESULT_VERSION','Versão da edição inválida.',409);
      job.execution=message.execution;
      if (['rejected','unknown'].includes(message.execution)) job.save='not_requested';
      else {job.targetVersion=message.targetVersion;job.save='pending';this.arm(job,75000);}
      // Store only bounded metadata, never query output or inserted document text.
      if (message.result) job.result={changed:message.result.changed === true,...(typeof message.result.createdId === 'string' ? {createdId:message.result.createdId.slice(0,128)}:{})};
    }
    if (message.save) {
      if (!['applied','partial'].includes(job.execution) || !['saved','failed'].includes(message.save)) throw failure('RESULT_STATE','Resultado de gravação inválido.',409);
      // Once the original is confirmed, a duplicated/late failure receipt must
      // not regress its state (for example after a lost HTTP acknowledgement).
      if(job.save==='saved')return;
      const session=this.store.get(job.documentId);
      if (message.save === 'saved' && (session.committed < job.targetVersion || session.conflicted || session.error || session.stage)) throw failure('SAVE_UNCONFIRMED','O arquivo original ainda não confirmou esta edição.',409);
      job.save=message.save;
      if (message.save === 'saved') {
        delete job.saveError;
        if(job.executionError)job.error=job.executionError;else delete job.error;
      }
    }
    if (message.error) {
      job.error=safeError(message.error);
      job[message.save?'saveError':'executionError']=job.error;
    }
    await this.persist(job); this.notify(job);
  }
  async resumeSave(id) {
    const job=this.jobs.get(id);
    if (!job) throw failure('NOT_FOUND','Operação não encontrada.',404);
    if (!['applied','partial'].includes(job.execution)) throw failure('RESULT_STATE','Não há edição confirmada para gravar.',409);
    if (job.save === 'saved') return this.command(id);
    const editor=this.select(job.documentId,job.editorId);
    if (editor.key !== job.key) throw failure('STALE_EXECUTOR','A geração do documento mudou.',409);
    if (job.save !== 'pending') {
      job.save='pending'; await this.persist(job);
      // Disconnect or physical confirmation can finish this save during I/O.
      if(job.save!=='pending')return this.command(id);
      try {
        const current=this.select(job.documentId,job.editorId);
        if(current!==editor||current.key!==job.key)throw failure('STALE_EXECUTOR','A conexão do documento mudou.',409);
        this.arm(job,75000);
        current.send({kind:'save',id:job.id,epoch:current.epoch,deadline:Date.now()+60000});
      } catch(error) {await this.expire(job,error.code||'EDITOR_OFFLINE');}
    }
    return this.command(id);
  }
  async confirmCommitted(documentId) {
    const session=this.store.get(documentId);
    if(session.conflicted||session.error||session.stage)return;
    let journalFailure;
    for(const job of this.jobs.values()) {
      if(job.documentId!==documentId||job.key!==session.key||!['applied','partial'].includes(job.execution)||job.save==='saved'||session.committed<job.targetVersion)continue;
      job.save='saved';delete job.saveError;
      if(job.executionError)job.error=job.executionError;else delete job.error;
      try{await this.persist(job);}catch(error){journalFailure ||= error;}finally{this.notify(job);}
    }
    if(journalFailure)throw journalFailure;
  }
  wait(id, milliseconds=65000) {
    const job=this.jobs.get(id); this.command(id);
    if (finished(job)) return Promise.resolve(this.command(id));
    return new Promise(resolve => {
      const done=value=>{clearTimeout(timer);this.waiters.get(id)?.delete(done);resolve(value);};
      const timer=setTimeout(()=>done(this.command(id)),milliseconds);timer.unref();
      if (!this.waiters.has(id)) this.waiters.set(id,new Set());
      this.waiters.get(id).add(done);
    });
  }
  async plugin(session, hostOrigin, engineOrigin) {
    if (!['docx','dotx'].includes(session.extension)) return;
    const state=await readJSON(join(this.root,'plugin.json')).catch(error=>{if(error.code!=='ENOENT')throw error;return null;});
    if (!state?.ready || state.version !== '10.0.0-169') return;
    const bootstrap=this.bootstrap(session,hostOrigin,engineOrigin);
    return {bootstrap,config:{pluginsData:[`${engineOrigin}/sdkjs-plugins/local-agent-editor/config.json?v=${state.revision}`],autostart:[AGENT_GUID],options:{[AGENT_GUID]:{editorId:bootstrap.editorId,epoch:bootstrap.epoch,nonce:bootstrap.nonce,hostOrigin,documentId:session.id}}}};
  }
  close() {
    for(const editor of this.editors.values())clearTimeout(editor.bootstrapTimer);
    this.editors.clear();
    for(const timer of this.timers.values())clearTimeout(timer);
    this.timers.clear();
    for(const query of this.queries.values())query.reject(failure('EDITOR_OFFLINE','A ponte encerrou.',503));
    for(const job of this.jobs.values())this.notify(job);
    return Promise.allSettled([...this.writes]);
  }
}
