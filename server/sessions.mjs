import { mkdir, mkdtemp, readdir, readFile, rm, rename } from 'node:fs/promises';
import { join, basename, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { atomicWrite, native, validateDocument, readJSON, formats, failure } from './files.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const saveInProgress = session => Boolean(session.inflight && Date.now() - session.inflight.startedAt < 45_000);
export class SessionStore {
  constructor({ root, engineRevision = '', refreshEditors }) {
    this.engineRevision = engineRevision;
    this.refreshEditors = refreshEditors;
    this.root = root;
    this.sessions = new Map();
    this.queues = new Map();
  }
  async init() {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    for (const entry of await readdir(this.root, { withFileTypes: true })) {
      if (!entry.isDirectory() || !/^[a-f0-9-]{36}$/.test(entry.name)) continue;
      const session = await readJSON(join(this.root, entry.name, 'session.json'));
      if (session.id !== entry.name || !formats[session.extension]) throw new Error('Sessão local inválida. Os dados foram preservados.');
      this.sessions.set(session.id, session);
      const interruptedRequest = session.inflight;
      if (interruptedRequest) {
        session.inflight = null;
        session.unconfirmedAfterRestart = session.version > session.committed;
      }
      if (session.pendingCandidate) {
        const pending = session.pendingCandidate;
        try {
          const path = join(this.directory(session), pending.name);
          const bytes = await readFile(path);
          if (hash(bytes) !== pending.hash) throw new Error('Recuperação incompleta.');
          await validateDocument(path, session.extension);
          this.promoteCandidate(session, pending);
        } catch {
          session.pendingCandidate = null;
          session.error = { code: 'INTERRUPTED_SAVE', message: 'O salvamento foi interrompido. A última recuperação válida foi preservada; confira o documento antes de continuar.' };
        }
        session.inflight = null;
        await this.persist(session);
      }
      if (session.stage && !session.conflicted) {
        const probe = join(this.directory(session), 'restart-check');
        try {
          const current = await native('snapshot', session.path, probe);
          let result = current;
          if (current.hash !== session.stage.hash) {
            const candidate = this.recoveryPath(session.id);
            const bytes = await readFile(candidate);
            if (hash(bytes) !== session.stage.hash) throw failure('INTERRUPTED_SAVE', 'A recuperação está incompleta. O original foi preservado.');
            await validateDocument(candidate, session.extension);
            result = await native('replace', session.path, candidate, session.expected.hash, session.expected.identity);
          }

          session.expected = result;
          session.committed = Math.max(session.committed, session.stage.version);
          session.closed = session.stage.final;
          session.lastSavedAt = new Date().toISOString();
          session.stage = null;
          session.inflight = null;
          session.error = null;
          if (session.committed >= session.version) session.unconfirmedAfterRestart = false;
          await this.persist(session);
        } catch (error) {
          session.inflight = null;
          if (error.code === 'CONFLICT') session.conflicted = true;
          session.error = { code: error.code || 'INTERRUPTED_SAVE', message: error.message };
          await this.persist(session);
        } finally { await rm(probe, { force: true }); }
      }
      if (interruptedRequest) await this.persist(session);
    }
  }
  directory(session) { return join(this.root, session.id); }
  promoteCandidate(session, candidate) {
    session.candidate = candidate.name;
    session.recoveryInvalid = false;
    session.candidateHash = candidate.hash;
    session.candidateVersion = candidate.version;
    session.stage = { hash: candidate.hash, version: candidate.version, final: candidate.final };
    session.lastSequence = Math.max(session.lastSequence, candidate.sequence);
    session.finalReceived = candidate.final;
    session.pendingCandidate = null;
    session.unconfirmedAfterRestart = Boolean(session.unconfirmedAfterRestart && candidate.version < session.version);
  }
  get(id) {
    const session = this.sessions.get(id);
    if (!session) throw failure('NOT_FOUND', 'Documento não encontrado.', 404);
    return session;
  }
  async persist(session) { await atomicWrite(join(this.directory(session), 'session.json'), JSON.stringify(session)); }
  enqueue(id, operation) {
    const previous = this.queues.get(id) || Promise.resolve();
    const current = previous.catch(() => {}).then(operation);
    this.queues.set(id, current);
    current.finally(() => { if (this.queues.get(id) === current) this.queues.delete(id); }).catch(() => {});
    return current;
  }
  markEditorMissing(id, key, revision = 0) {
    return this.enqueue(id, async () => {
      const session = this.get(id);
      if (session.key !== key) throw failure('STALE_SESSION', 'Consulta de outra sessão.', 409);
      if ((session.presenceRevision || 0) !== revision) return;
      session.activeEditors = 0;
      session.closed = true;
      await this.persist(session);
    });
  }
  async open(path) {
    return this.enqueue('open', async () => {
      if (typeof path !== 'string' || !path.startsWith('/') || path.includes('\0')) throw failure('PATH', 'Informe o caminho absoluto do arquivo original.');
      const extension = extname(path).slice(1).toLowerCase();
      if (!formats[extension]) throw failure('FORMAT', 'Abra um DOCX, DOTX, XLSX, PPTX ou PDF.');
      const id = randomUUID();
      const directory = join(this.root, id);
      await mkdir(directory, { mode: 0o700 });
      const snapshot = join(directory, `source.${extension}`);
      try {
        let metadata = await native('snapshot', path, snapshot);
        await validateDocument(snapshot, extension, { opening: true });
        const existing = [...this.sessions.values()].find(session => session.path === metadata.path);
        if (existing) {
          const seenExpected = existing.expected, seenClosed = existing.closed;
          const rollover = existing.closed || metadata.hash !== existing.expected.hash || metadata.identity !== existing.expected.identity
            || (this.engineRevision && existing.engineRevision !== this.engineRevision) || (existing.conflicted && !this.status(existing.id).pending);
          // The native info command awaits its callback, which uses the per-session queue.
          if (rollover && this.refreshEditors && (!existing.closed || existing.activeEditors > 0)) await this.refreshEditors(existing);
          return await this.enqueue(existing.id, async () => {
            // A native save may replace the original while info or the session queue is pending.
            if ((rollover && this.refreshEditors) || existing.expected !== seenExpected || existing.closed !== seenClosed) {
              metadata = await native('snapshot', path, snapshot);
              await validateDocument(snapshot, extension, { opening: true });
            }
            const changed = metadata.hash !== existing.expected.hash || metadata.identity !== existing.expected.identity;
            const unresolved = this.status(existing.id).pending;
            const engineChanged = this.engineRevision && existing.engineRevision !== this.engineRevision;
            if (engineChanged && (unresolved || existing.inflight)) throw failure('ENGINE_CHANGED', 'O motor mudou. Preserve a recuperação com a versão anterior antes de reabrir este documento.', 409);
            if (changed && (unresolved || existing.inflight)) {
              existing.conflicted = true;
              existing.error = { code: 'CONFLICT', message: 'O original mudou fora do editor. Salve uma cópia de recuperação antes de reabrir a versão externa.' };
            } else if (existing.closed || changed || engineChanged || (existing.conflicted && !unresolved)) {
              if (unresolved || existing.inflight) throw failure('UNSAVED', 'Preserve as alterações pendentes antes de reabrir o documento.', 409);
              if (existing.activeEditors > 0) throw failure('EDITOR_OPEN', 'Feche o documento no editor antes de iniciar outra sessão.', 409);
              if (this.refreshEditors && !existing.closed) throw failure('EDITOR_FINISHING', 'Aguarde o editor concluir o salvamento antes de reabrir o documento.', 409);
              await rename(snapshot, join(this.directory(existing), `source.${extension}`));
              Object.assign(existing, { key: randomUUID(), capability: randomBytes(32).toString('hex'), expected: metadata,
                engineRevision: this.engineRevision, version: 0, committed: 0, recovered: 0, recoveredHash: null, candidateVersion: 0, recoveryInvalid: false, conflicted: false, stage: null, pendingCandidate: null, finalReceived: false, closed: false, activeEditors: 0, inflight: null, error: null });
            }
            await this.persist(existing);
            return { ...existing };
          });
        }
        const session = { id, path: metadata.path, extension, key: randomUUID(), capability: randomBytes(32).toString('hex'),
          expected: metadata, engineRevision: this.engineRevision, version: 0, committed: 0, sequence: 0, lastSequence: 0, closed: false,
          inflight: null, error: null, candidate: null, candidateVersion: 0, recovered: 0, conflicted: false, stage: null, lastSavedAt: null };
        this.sessions.set(id, session);
        await this.persist(session);
        return { ...session };
      } finally {
        if (!this.sessions.has(id)) await rm(directory, { recursive: true, force: true });
      }
    });
  }
  status(id) {
    const session = this.get(id);
    const pending = session.version > Math.max(session.committed, session.recovered || 0) ||
      Boolean(session.stage && session.stage.version > (session.recovered || 0));
    const saving = saveInProgress(session);
    const error = pending && session.inflight && !saving
      ? { code: 'SAVE_TIMEOUT', message: 'O editor não confirmou a gravação. Tente salvar novamente ou escolha como fechar o documento.' }
      : session.error;
    return { id: session.id, title: basename(session.path), path: session.path, version: session.version,
      recoveryVersion: session.candidateVersion || 0, pending, saving, error, lastSavedAt: session.lastSavedAt,
      recovery: Boolean(session.candidate), recoveryInvalid: Boolean(session.recoveryInvalid), closed: session.closed };
  }
  dirty(id) {
    return this.enqueue(id, async () => {
      const session = this.get(id);
      session.version += 1;
      await this.persist(session);
      return this.status(id);
    });
  }
  beginSave(id) {
    return this.enqueue(id, async () => {
      const session = this.get(id);
      if (this.engineRevision && session.engineRevision !== this.engineRevision) throw failure('ENGINE_CHANGED', 'Reabra o documento com a revisão atual do motor antes de gravar.', 409);
      if (session.closed) throw failure('CLOSED', 'Reabra o documento para iniciar outra sessão.');
      if (saveInProgress(session)) return { ...session.inflight, reused: true };
      const ticket = { sequence: ++session.sequence, version: session.version, startedAt: Date.now() };
      session.inflight = ticket;
      if (!session.conflicted) session.error = null;
      await this.persist(session);
      return { ...ticket };
    });
  }
  discard(id, key, version) {
    return this.enqueue(id, async () => {
      const session = this.get(id);
      if (session.key !== key || session.version !== version || saveInProgress(session) || session.pendingCandidate) {
        throw failure('UNSAVED', 'As alterações mudaram ou estão sendo gravadas. Confira o documento antes de fechar.', 409);
      }
      if (session.activeEditors > 1) throw failure('EDITOR_OPEN', 'Feche as outras janelas deste documento antes de descartar alterações.', 409);
      // Revoke the old key before accepting any delayed callback from the editor.
      const discarded = { ...session, key: randomUUID(), capability: randomBytes(32).toString('hex'),
        version: session.committed, recovered: 0, recoveredHash: null, stage: null,
        candidateVersion: 0, recoveryInvalid: false, unconfirmedAfterRestart: false,
        inflight: null, error: null, closed: true, activeEditors: 0 };
      await this.persist(discarded);
      Object.assign(session, discarded);
      return this.status(id);
    });
  }
  commandFailed(id, ticket, error, key) {
    return this.enqueue(id, async () => {
      const session = this.get(id);
      if (key !== undefined && session.key !== key) return;
      if (session.inflight?.sequence === ticket.sequence) session.inflight = null;
      session.error = { code: error.code || 'SAVE_FAILED', message: error.message };
      await this.persist(session);
    });
  }
  noChanges(id, ticket) {
    return this.enqueue(id, async () => {
      const session = this.get(id);
      if (session.inflight?.sequence !== ticket.sequence) return;
      if (session.recoveryInvalid || (session.unconfirmedAfterRestart && ticket.version > session.committed && (session.candidateVersion || 0) < ticket.version)) {
        throw failure('NO_CONFIRMED_SNAPSHOT', 'O editor não gerou uma nova versão. Você pode continuar editando e tentar salvar de novo, ou fechar descartando as alterações pendentes.');
      }
      const probe = join(this.directory(session), 'check-original');
      try {
        if (session.conflicted) {
          if (session.candidate) {
            session.candidateVersion = Math.max(session.candidateVersion || 0, ticket.version);
            if (session.stage) session.stage.version = session.candidateVersion;
          }
          if (session.inflight?.sequence === ticket.sequence) session.inflight = null;
          await this.persist(session);
          return;
        }
        const current = await native('snapshot', session.path, probe);
        if (current.hash !== session.expected.hash || current.identity !== session.expected.identity) throw failure('CONFLICT', 'O original mudou fora do ONLYOFFICE.', 409);
        session.committed = Math.max(session.committed, ticket.version);
        if (session.inflight?.sequence === ticket.sequence) session.inflight = null;
        session.error = null;
        await this.persist(session);
      } finally { await rm(probe, { force: true }); }
    });
  }
  recoveryPath(id) {
    const session = this.get(id);
    if (!session.candidate) throw failure('NO_RECOVERY', 'Ainda não existe uma cópia de recuperação.');
    return join(this.directory(session), session.candidate);
  }
  copyRecovery(id, path) {
    return this.enqueue(id, async () => {
      const session = this.get(id);
      if (typeof path !== 'string' || !path.startsWith('/') || extname(path).slice(1).toLowerCase() !== session.extension) throw failure('PATH', 'Escolha um caminho absoluto com a extensão original.');
      if ((session.candidateVersion || 0) < session.version || saveInProgress(session)) throw failure('RECOVERY_STALE', 'Aguarde a atualização da cópia com as últimas alterações.', 409);
      const candidate = this.recoveryPath(id);
      const directory = await mkdtemp(join(tmpdir(), 'onlyoffice-recovery-'));
      try {
        const snapshot = join(directory, 'recovery.' + session.extension);
        const { hash: snapshotHash } = await native('snapshot', candidate, snapshot);
        const expectedHash = session.candidateHash || session.stage?.hash;
        try {
          if (expectedHash && snapshotHash !== expectedHash) throw failure('FORMAT', 'A recuperação mudou.');
          if (!expectedHash || session.extension === 'pdf') await validateDocument(snapshot, session.extension);
        } catch (error) {
          if (error.code !== 'FORMAT') throw error;
          session.recoveryInvalid = true;
          await this.persist(session);
          throw failure('RECOVERY_INVALID', 'A cópia de recuperação está incompleta. É preciso gerar uma nova cópia.', 409);
        }
        const result = await native('copy', path, snapshot);
        session.recoveryInvalid = false;
        session.recovered = session.candidateVersion || 0;
        session.recoveredHash = result.hash;
        await this.persist(session);
        return { ...result, state: this.status(id) };
      } finally { await rm(directory, { recursive: true, force: true }); }
    });
  }
  async accept(id, key, payload, bytes) {
    return this.enqueue(id, async () => {
      const session = this.get(id);
      if (session.key !== key || payload.key !== key) throw failure('STALE_SESSION', 'Callback de outra sessão.', 409);
      if (payload.status === 1) {
        session.presenceRevision = (session.presenceRevision || 0) + 1;
        session.activeEditors = Array.isArray(payload.users) ? payload.users.length : 1;
        session.closed = false;
        await this.persist(session);
        return;
      }
      if (payload.status === 4) {
        session.presenceRevision = (session.presenceRevision || 0) + 1;
        session.activeEditors = 0;
        session.closed = true;
        await this.persist(session);
        return;
      }
      if (![2, 6].includes(payload.status)) {
        if ([3, 7].includes(payload.status)) {
          session.inflight = null;
          session.error = { code: 'EDITOR_SAVE_ERROR', message: 'O editor informou uma falha ao gerar o arquivo. Mantenha o documento aberto e tente salvar novamente.' };
          await this.persist(session);
          throw failure('EDITOR_SAVE_ERROR', session.error.message);
        }
        return;
      }
      let ticket;
      try { ticket = payload.userdata ? JSON.parse(payload.userdata) : null; } catch {}
      if ((session.closed || session.finalReceived) && payload.status === 6) return;
      if (payload.status === 6 && (!Number.isSafeInteger(ticket?.sequence) || ticket.sequence < 1 || ticket.sequence > session.sequence || !Number.isSafeInteger(ticket?.version) || ticket.version > session.version)) {
        throw failure('SAVE_TICKET', 'Pedido de salvamento não identificado.');
      }
      if (payload.status === 6 && ticket.sequence <= session.lastSequence) return;
      const candidate = `recovery-${randomUUID()}.${session.extension}`;
      const candidatePath = join(this.directory(session), candidate);
      try {
        if (payload.filetype && payload.filetype !== session.extension) throw failure('FORMAT', 'O editor retornou um formato diferente do original.');
        if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > 104857600) throw failure('FORMAT', 'O arquivo retornado está vazio ou excede 100 MB.');
        session.pendingCandidate = { name: candidate, hash: hash(bytes), version: payload.status === 2 ? session.version : ticket.version,
          sequence: ticket?.sequence || session.sequence, final: payload.status === 2 };
        await this.persist(session);
        await atomicWrite(candidatePath, bytes);
        await validateDocument(candidatePath, session.extension);
        const previous = session.candidate;
        this.promoteCandidate(session, session.pendingCandidate);
        await this.persist(session);
        if (previous && previous !== candidate) await rm(join(this.directory(session), previous), { force: true });
        if (session.conflicted && session.stage.version <= session.recovered && session.stage.hash === session.recoveredHash) {
          session.closed = payload.status === 2;
        if (session.closed) session.activeEditors = 0;
          session.stage = null;
          session.inflight = null;
          await this.persist(session);
          return;
        }
        if (session.conflicted) throw failure('CONFLICT', 'O original foi preservado. A versão mais recente do editor está disponível para salvar uma cópia de recuperação.', 409);
        const result = await native('replace', session.path, candidatePath, session.expected.hash, session.expected.identity);
        session.expected = result;
        session.committed = Math.max(session.committed, session.stage.version);
        session.closed = payload.status === 2;
        if (session.closed) session.activeEditors = 0;
        session.lastSequence = Math.max(session.lastSequence, ticket?.sequence || session.sequence);
        if (!ticket || session.inflight?.sequence === ticket.sequence) session.inflight = null;
        session.lastSavedAt = new Date().toISOString();
        session.stage = null;
        session.error = null;
        await this.persist(session);
      } catch (error) {
        if (session.candidate !== candidate) await rm(candidatePath, { force: true });
        session.pendingCandidate = null;
        session.inflight = null;
        if (error.code === 'FORMAT' && session.version > session.committed) session.unconfirmedAfterRestart = true;
        if (error.code === 'CONFLICT') session.conflicted = true;
        session.error = { code: error.code || 'SAVE_FAILED', message: error.message };
        await this.persist(session);
        throw error;
      }
    });
  }
}
