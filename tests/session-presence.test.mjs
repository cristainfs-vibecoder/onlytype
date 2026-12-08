import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles('bin/onlyoffice-files');
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout } from 'node:timers/promises';
import { createApp } from '../server/app.mjs';
import { SessionStore } from '../server/sessions.mjs';
import { sign, verify } from '../server/security.mjs';
import { docx } from './helpers.mjs';

// Real filesystem, SessionStore, HTTP handlers and signed native callbacks.
// The external DocumentServer is replaced by its pinned info protocol only.
async function fixture(t, { mode = 'missing', revision = 'engine-a' } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-presence-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const path = await docx(root, 'fictitious.docx', 'Conteúdo que deve permanecer igual');
  const data = join(root, 'data');
  const old = new SessionStore({ root: join(data, 'sessions'), engineRevision: 'engine-a' });
  await old.init();
  const session = await old.open(path);
  await old.accept(session.id, session.key, { key: session.key, status: 1, users: ['old-client'] });
  const control = { mode, requests: 0, fonts: { state: { syncing: false }, async sync() {} } };
  let app;
  const engine = createServer(async (request, response) => {
    try {
      assert.equal(request.url, '/coauthoring/CommandService.ashx');
      const chunks = []; for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks));
      const command = verify(body.token, 'synthetic-engine-secret');
      assert.equal(command.c, 'info'); assert.equal(command.key, session.key);
      control.requests++;
      const mode = control.mode;
      if (mode === 'transport') { response.destroy(); return; }
      if (mode === 'error') { response.end(JSON.stringify({ key: command.key, error: 3 })); return; }
      if (mode === 'malformed') { response.end(JSON.stringify({ key: command.key, error: 0, users: 'invalid' })); return; }
      if (mode === 'wrong-key') { response.end(JSON.stringify({ key: 'other-session', error: 1 })); return; }
      if (mode !== 'missing') {
        const current = app.store.get(session.id);
        const payload = { key: command.key, status: mode === 'closed' ? 4 : 1,
          ...(mode === 'live' ? { users: ['real-client'] } : mode === 'assembling' ? { users: [] } : {}) };
        const callback = await fetch(`${app.origin}/bridge/${session.id}/${command.key}/callback?cap=${current.capability}`, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...payload, token: sign(payload, 'synthetic-engine-secret') }), signal: AbortSignal.timeout(3000),
        });
        assert.equal(callback.status, 200);
        assert.equal((await callback.json()).error, 0);
      }
      if (control.beforeResponse) await control.beforeResponse();
      response.end(JSON.stringify({ key: command.key, error: mode === 'missing' ? 1 : 0,
        ...(mode === 'missing' ? {} : { users: mode === 'live' ? ['real-client'] : [] }) }));
    } catch (error) { response.statusCode = 500; response.end(JSON.stringify({ error: String(error) })); }
  });
  await new Promise(resolve => engine.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => engine.close(resolve)));
  app = await createApp({ root: data, engineRevision: revision, fonts: control.fonts,
    engineOrigin: `http://127.0.0.1:${engine.address().port}`, jwtSecret: 'synthetic-engine-secret', secret: 'synthetic-local-secret' });
  await app.listen(0);
  t.after(() => new Promise(resolve => app.server.close(resolve)));
  const stop = () => fetch(`${app.origin}/api/shutdown`, { method: 'POST', headers: { authorization: 'Bearer synthetic-local-secret' }, signal: AbortSignal.timeout(5000) });
  return { app, control, session, path, stop, original: await readFile(path) };
}

test('a stale persisted editor count cannot permanently prevent shutdown when native session is absent', { skip }, async t => {
  const f = await fixture(t);
  const response = await f.stop();
  assert.equal(response.status, 200);
  assert.equal(f.app.store.get(f.session.id).activeEditors, 0);
  assert.equal(f.app.store.get(f.session.id).closed, true);
  assert.deepEqual(await readFile(f.path), f.original);
});

test('shutdown verifies and protects an editor still connected after the bridge restarts', { skip }, async t => {
  const f = await fixture(t, { mode: 'live' });
  f.app.store.get(f.session.id).activeEditors = 0;
  const response = await f.stop();
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error, 'EDITOR_OPEN');
  assert.equal(f.control.requests, 1);
  assert.deepEqual(await readFile(f.path), f.original);
});

test('zero connected users does not mean the native pending assembly may be discarded', { skip }, async t => {
  const f = await fixture(t, { mode: 'assembling' });
  const response = await f.stop();
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error, 'EDITOR_FINISHING');
  assert.equal(f.app.store.get(f.session.id).closed, false);
});

test('the editor can request a fresh key when the last session already ended in the engine', { skip }, async t => {
  const f = await fixture(t);
  const response = await fetch(`${f.app.origin}/api/documents/${f.session.id}/config?refresh=${f.session.key}`, {
    headers: { authorization: 'Bearer synthetic-local-secret' },
  });
  assert.equal(response.status, 200);
  assert.notEqual((await response.json()).config.document.key, f.session.key);
  assert.equal(f.control.requests, 1);
  assert.deepEqual(await readFile(f.path), f.original);
});

test('the refresh request cannot replace the key while the previous editor is still saving', { skip }, async t => {
  const f = await fixture(t, { mode: 'assembling' });
  const response = await fetch(`${f.app.origin}/api/documents/${f.session.id}/config?refresh=${f.session.key}`, {
    headers: { authorization: 'Bearer synthetic-local-secret' },
  });
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error, 'EDITOR_FINISHING');
  assert.equal(f.app.store.get(f.session.id).key, f.session.key);
});

test('a native presence error fails closed without clearing the cached editor count', { skip }, async t => {
  const f = await fixture(t, { mode: 'error' });
  const response = await f.stop();
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, 'ENGINE_PRESENCE');
  assert.equal(f.app.store.get(f.session.id).activeEditors, 1);
});

test('local pending edits still block shutdown and are never committed by a presence query', { skip }, async t => {
  const f = await fixture(t);
  await f.app.store.dirty(f.session.id);
  const response = await f.stop();
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error, 'UNSAVED');
  assert.equal(f.app.store.get(f.session.id).committed, 0);
  assert.equal(f.app.store.status(f.session.id).pending, true);
  assert.deepEqual(await readFile(f.path), f.original);
});

test('native close callback can finish before re-key without deadlocking the session queue', { skip }, async t => {
  const f = await fixture(t, { mode: 'closed', revision: 'engine-b' });
  const opened = await f.app.store.open(f.path);
  assert.notEqual(opened.key, f.session.key);
  assert.equal(opened.activeEditors, 0);
  assert.equal(f.control.requests, 1);
  await assert.rejects(f.app.store.accept(opened.id, f.session.key, { key: f.session.key, status: 4 }), { code: 'STALE_SESSION' });
  assert.equal(f.app.store.get(opened.id).activeEditors, 0);
});

test('a clean file cannot be re-keyed while the old native editor remains connected', { skip }, async t => {
  const f = await fixture(t, { mode: 'live', revision: 'engine-b' });
  await assert.rejects(f.app.store.open(f.path), { code: 'EDITOR_OPEN' });
  assert.equal(f.app.store.get(f.session.id).key, f.session.key);
  assert.deepEqual(await readFile(f.path), f.original);
});

for (const mode of ['malformed', 'wrong-key', 'transport']) test(`an invalid native ${mode} response cannot clear editor protection`, { skip }, async t => {
  const f = await fixture(t, { mode });
  const response = await f.stop();
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, 'ENGINE_PRESENCE');
  assert.equal(f.app.store.get(f.session.id).activeEditors, 1);
});

test('edits arriving during the native query still block shutdown', { skip }, async t => {
  const f = await fixture(t);
  f.control.beforeResponse = () => f.app.store.dirty(f.session.id);
  const response = await f.stop();
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error, 'UNSAVED');
  assert.equal(f.app.store.status(f.session.id).pending, true);
  assert.deepEqual(await readFile(f.path), f.original);
});

test('edits arriving during the native query prevent re-key and keep their recovery metadata', { skip }, async t => {
  const f = await fixture(t, { revision: 'engine-b' });
  f.control.beforeResponse = () => f.app.store.dirty(f.session.id);
  await assert.rejects(f.app.store.open(f.path), { code: 'ENGINE_CHANGED' });
  assert.equal(f.app.store.get(f.session.id).key, f.session.key);
  assert.equal(f.app.store.status(f.session.id).pending, true);
  assert.deepEqual(await readFile(f.path), f.original);
});

test('a delayed absence result for an old key never clears a different session', { skip }, async t => {
  const f = await fixture(t);
  await assert.rejects(f.app.store.markEditorMissing(f.session.id, 'other-key'), { code: 'STALE_SESSION' });
  assert.equal(f.app.store.get(f.session.id).activeEditors, 1);
  assert.equal(f.app.store.get(f.session.id).closed, false);
});

test('opening an unchanged session does not query the engine or change its key', { skip }, async t => {
  const f = await fixture(t);
  assert.equal((await f.app.store.open(f.path)).key, f.session.key);
  assert.equal(f.control.requests, 0);
});

test('native assembly with no connected users still prevents re-key', { skip }, async t => {
  const f = await fixture(t, { mode: 'assembling', revision: 'engine-b' });
  await assert.rejects(f.app.store.open(f.path), { code: 'EDITOR_FINISHING' });
  assert.equal(f.app.store.get(f.session.id).key, f.session.key);
  assert.deepEqual(await readFile(f.path), f.original);
});

test('a final save received during info becomes the source of the new session', { skip }, async t => {
  const f = await fixture(t, { mode: 'closed', revision: 'engine-b' });
  const latest = await readFile(await docx(dirname(f.path), 'latest.docx', 'Última versão salva pelo motor'));
  f.control.beforeResponse = async () => {
    await f.app.store.dirty(f.session.id);
    await f.app.store.accept(f.session.id, f.session.key, { key: f.session.key, status: 2 }, latest);
  };
  const opened = await f.app.store.open(f.path);
  assert.notEqual(opened.key, f.session.key);
  assert.deepEqual(await readFile(f.path), latest);
  assert.deepEqual(await readFile(join(f.app.store.directory(opened), 'source.docx')), latest);
});

for (const action of ['shutdown', 'rekey']) test(`a newer connect callback takes precedence over an absent response during ${action}`, { skip }, async t => {
  const f = await fixture(t, { revision: action === 'rekey' ? 'engine-b' : 'engine-a' });
  f.control.beforeResponse = () => f.app.store.accept(f.session.id, f.session.key, { key: f.session.key, status: 1, users: ['late-client'] });
  if (action === 'shutdown') {
    const response = await f.stop();
    assert.equal(response.status, 409);
    assert.equal((await response.json()).error, 'EDITOR_OPEN');
  } else await assert.rejects(f.app.store.open(f.path), { code: 'EDITOR_OPEN' });
  assert.equal(f.app.store.get(f.session.id).activeEditors, 1);
  assert.equal(f.app.store.get(f.session.id).closed, false);
  assert.equal(f.app.store.get(f.session.id).key, f.session.key);
});

test('font synchronization started during info still prevents shutdown', { skip }, async t => {
  const f = await fixture(t);
  f.control.beforeResponse = () => { f.control.fonts.state.syncing = true; };
  const response = await f.stop();
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error, 'FONT_SYNC_ACTIVE');
});

for (const mode of ['closed', 'live', 'assembling']) test(`native ${mode} presence leaves pending recovery and original bytes intact`, { skip }, async t => {
  const f = await fixture(t, { mode, revision: 'engine-b' });
  await f.app.store.dirty(f.session.id);
  const s = f.app.store.get(f.session.id);
  Object.assign(s, { candidate: 'retained.docx', candidateVersion: 1, recovered: 0, recoveredHash: 'retained-hash', stage: { version: 1, hash: 'retained-hash', final: false } });
  const before = JSON.stringify([s.version, s.committed, s.candidate, s.candidateVersion, s.recovered, s.recoveredHash, s.stage]);
  await assert.rejects(f.app.store.open(f.path), { code: 'ENGINE_CHANGED' });
  assert.equal(JSON.stringify([s.version, s.committed, s.candidate, s.candidateVersion, s.recovered, s.recoveredHash, s.stage]), before);
  assert.equal(f.app.store.status(s.id).pending, true);
  assert.deepEqual(await readFile(f.path), f.original);
});

for (const status of [2, 6]) test(`a status-${status} save queued before open cannot replace its source with the pre-save snapshot`, { skip }, async t => {
  const f = await fixture(t);
  const latest = await readFile(await docx(dirname(f.path), 'latest.docx', 'Salvamento que aguardava a fila'));
  await f.app.store.dirty(f.session.id);
  const ticket = status === 6 ? await f.app.store.beginSave(f.session.id) : null;
  let release, entered;
  const started = new Promise(resolve => { entered = resolve; });
  const gate = f.app.store.enqueue(f.session.id, () => new Promise(resolve => { release = resolve; entered(); }));
  await started;
  const saved = f.app.store.accept(f.session.id, f.session.key, { key: f.session.key, status, ...(ticket ? { userdata: JSON.stringify(ticket) } : {}) }, latest);
  const tail = f.app.store.queues.get(f.session.id);
  const opening = f.app.store.open(f.path);
  const deadline = Date.now() + 2000;
  try {
    while (f.app.store.queues.get(f.session.id) === tail && Date.now() < deadline) await setTimeout(5);
    assert.notEqual(f.app.store.queues.get(f.session.id), tail, 'open must wait behind the queued native save');
  } finally { release(); }
  await gate; await saved;
  const opened = await opening;
  assert.deepEqual(await readFile(f.path), latest);
  if (status === 2) {
    assert.notEqual(opened.key, f.session.key);
    assert.deepEqual(await readFile(join(f.app.store.directory(opened), 'source.docx')), latest);
  } else assert.equal(opened.key, f.session.key);
  assert.equal(f.control.requests, 0);
  const nextTicket = await f.app.store.beginSave(opened.id);
  await f.app.store.noChanges(opened.id, nextTicket);
  assert.equal(f.app.store.status(opened.id).error, null);
});
