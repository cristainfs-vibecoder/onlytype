import { sha256 } from '../scripts/release-manifest.mjs';
import { digest } from './files.mjs';
import { realpath, stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { basename, extname, isAbsolute, normalize } from 'node:path';
import { EventEmitter } from 'node:events';
import { AgentService } from '../server/agent.mjs';
import { failure } from '../server/files.mjs';
import { validateReceipt } from '../shared/agent-contract.mjs';
import { savedEvidence, selectPath } from './agent-logic.mjs';

export async function canonicalPath(path) {
  if(typeof path!=='string'||!isAbsolute(path)||path.length>4096||path.includes('\0'))throw failure('INVALID_PATH','An absolute local file path is required.',400);
  const canonical=await realpath(normalize(path));
  if(!['.docx','.dotx'].includes(extname(canonical).toLowerCase())||!(await stat(canonical)).isFile())throw failure('INVALID_PATH','Choose an existing DOCX or DOTX file.',400);
  return canonical;
}
export async function fileStamp(path) {
  const value = await stat(path, { bigint: true });
  return { mtimeNs: String(value.mtimeNs), size: Number(value.size), identity: `${value.dev}:${value.ino}` };
}
export const sameStamp = (a,b) => ['mtimeNs','size','identity'].every(key => a[key] === b[key]);
export async function diskEvidence(path) {
  const before = await fileStamp(path), hash = await sha256(path), after = await fileStamp(path);
  if (!sameStamp(before,after)) throw failure('FILE_BUSY','File changed while checking save evidence.',409);
  return { ...after, hash };
}
export class DesktopAgent extends AgentService {
  constructor(root) {
    const sessions=new Map();
    const store={sessions,get(id){const session=sessions.get(id);if(!session)throw failure('NOT_FOUND','Document is not connected.',404);return session;}};
    super({root,store});
    this.events=new EventEmitter();
    this.pendingJobs=new Set(); this.pendingSaves=new Map();
  }
  async attach(path,instanceId=randomUUID()) {
    if(!/^[a-f0-9-]{36}$/.test(instanceId))throw failure('INVALID_ARGUMENT','Invalid editor lifetime id.',400);
    path=await canonicalPath(path);
    const hex=digest(path);
    const id=[hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20,32)].join('-');
    let session=this.store.sessions.get(id);
    if(!session||![...this.editors.values()].some(e=>e.documentId===id)) {
      session={id,path,key:instanceId,version:0,committed:0};this.store.sessions.set(id,session);
    }
    const bootstrap=this.bootstrap(session,'file://','file://');
    const editor=this.editor(bootstrap.editorId);
    editor.path=path;editor.queue=[];
    this.connect(editor.editorId,editor.token,job=>{
      if(editor.poll){const deliver=editor.poll;editor.poll=null;deliver(job);}else editor.queue.push(job);
    });
    this.touch(editor);
    this.events.emit('connected',path);this.events.emit('activity');
    return {editorId:editor.editorId,epoch:editor.epoch,documentId:id,path};
  }
  touch(editor) {
    clearTimeout(editor.lease);
    editor.lease=setTimeout(()=>this.disconnect(editor.editorId),35000);editor.lease.unref();
  }
  async disconnect(id) {
    const editor=this.editors.get(id);
    if(editor){clearTimeout(editor.lease);editor.poll?.(null);editor.poll=null;}
    await super.disconnect(id);this.events.emit('activity');
  }
  async assertPath(documentId) {
    const session=this.store.get(documentId);
    if(await canonicalPath(session.path)!==session.path)throw failure('STALE_TARGET','The original file path changed.',409);
  }
  async query(documentId,request){await this.assertPath(documentId);return super.query(documentId,request);}
  async submit(documentId,request,key){await this.assertPath(documentId);return super.submit(documentId,request,key);}
  select(documentId,editorId) {
    const session=this.store.get(documentId);
    selectPath([...this.editors.values()],session.path);
    return super.select(documentId,editorId);
  }
  documents() {
    return [...this.store.sessions.values()].map(session=>({id:session.id,path:session.path,title:basename(session.path),ready:[...this.editors.values()].some(e=>e.documentId===session.id),editors:[...this.editors.values()].filter(e=>e.documentId===session.id).map(e=>({id:e.editorId,epoch:e.epoch}))}));
  }
  async checkState(editor,state) {
    let currentPath;try{currentPath=await canonicalPath(state?.path);}catch{}
    if(currentPath!==editor.path) {
      await this.disconnect(editor.editorId);throw failure('STALE_TARGET','The editor file path changed.',409);
    }
    this.touch(editor);
    if (state.modified !== false) return;
    const pending = this.pendingSaves.get(editor.editorId);
    if (!pending?.size) return;
    let after;
    try {
      const stamp = await fileStamp(editor.path);
      if (!editor.evidence || !sameStamp(stamp, editor.evidence)) editor.evidence = await diskEvidence(editor.path);
      after = editor.evidence;
    } catch { return; }
    for (const id of [...pending]) {
      const job = this.jobs.get(id), evidence = job?.desktopSave;
      if (!evidence || job.save !== 'pending') continue;
      if (savedEvidence({...evidence,after,path:editor.path,state:{...state,path:editor.path}})) {
        evidence.after=after;evidence.confirmedAt=Date.now();
        this.store.get(job.documentId).committed=job.targetVersion;
        await super.result(editor.editorId,undefined,{id:job.id,save:'saved'});
      }
    }
    this.events.emit('activity');
  }
  async receipt(editorId,message) {
    validateReceipt(message);
    const editor=this.editor(editorId);
    // Never accept a plugin's assertion of physical persistence.
    if(message.save)throw failure('SAVE_UNCONFIRMED','Only disk evidence can confirm a desktop save.',409);
    if(['applied','partial'].includes(message.execution)) {
      const job=this.jobs.get(message.id);
      if(!job||job.editorId!==editorId||job.execution!=='pending'||job.key!==editor.key)throw failure('STALE_EXECUTOR','The receipt is not for a pending command in this editor.',409);
      const session=this.store.get(editor.documentId);
      message={...message,targetVersion:session.version+1};
      session.version++;
    }
    await super.result(editorId,undefined,message);
    const job=this.jobs.get(message.id);
    if(job?.save==='pending'&&message.execution)await this.requestSave(job);
  }
  async saveEditor(job) {
    await this.assertPath(job.documentId);
    const editor=this.select(job.documentId);
    if(editor.key!==job.key)throw failure('STALE_EXECUTOR','Document generation changed.',409);
    job.editorId=editor.editorId;job.epoch=editor.epoch;
    await this.persist(job);
    return editor;
  }
  async requestSave(job) {
    const editor=await this.saveEditor(job);
    try {
      const before=await diskEvidence(editor.path);
      // Recorded before the save packet is dispatched, never after it.
      editor.evidence=before;
      job.desktopSave={before,requestedAt:Date.now(),attempt:randomUUID()};
      await this.persist(job);
      if(this.editor(editor.editorId)!==editor)throw failure('EDITOR_OFFLINE','Editor closed.',409);
      editor.send({kind:'save',id:job.id,epoch:editor.epoch,path:editor.path,deadline:Date.now()+60000});
    } catch(error){await this.expire(job,error.code||'SAVE_FAILED');}
  }
  async resumeSave(id) {
    const job=this.jobs.get(id);this.command(id);
    if(!['applied','partial'].includes(job.execution))throw failure('RESULT_STATE','No confirmed edit to save.',409);
    if(job.save==='saved'||job.save==='pending')return this.command(id);
    await this.saveEditor(job);
    job.save='pending';this.arm(job,75000);await this.requestSave(job);return this.command(id);
  }
  track(job) {
    if (job.execution === 'pending' || job.save === 'pending') this.pendingJobs.add(job.id);
    else this.pendingJobs.delete(job.id);
    for (const [editor, jobs] of this.pendingSaves) {
      jobs.delete(job.id); if (!jobs.size) this.pendingSaves.delete(editor);
    }
    if (job.save === 'pending') {
      if (!this.pendingSaves.has(job.editorId)) this.pendingSaves.set(job.editorId,new Set());
      this.pendingSaves.get(job.editorId).add(job.id);
    }
  }
  persist(job) { this.track(job); return super.persist(job); }
  notify(job){this.track(job);super.notify(job);this.events?.emit('activity');}
  async close(){for(const e of this.editors.values()){clearTimeout(e.lease);e.poll?.(null);}return super.close();}
}
