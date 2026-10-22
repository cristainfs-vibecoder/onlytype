import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { docx } from './helpers.mjs';
import { watch } from 'node:fs';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';

const { SessionStore } = await import('../server/sessions.mjs').catch(() => ({}));
async function fixture(context) {
  assert.equal(typeof SessionStore, 'function', 'A ponte de sessões precisa existir');
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-sessions-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const original = await docx(root, 'Peça original.docx', 'Original');
  const edited = await docx(root, 'edited.docx', 'Alterado');
  const store = new SessionStore({ root: join(root, 'data') });
  await store.init();
  const session = await store.open(original);
  return { root, original, edited, store, session };
}
async function saved(files, ticket, status = 6) {
  return files.store.accept(files.session.id, files.session.key, {
    key: files.session.key, status, filetype: 'docx', userdata: ticket ? JSON.stringify(ticket) : undefined,
  }, await readFile(files.edited));
}

test('an authenticated save replaces the physical original, without a download copy', async context => {
  const files = await fixture(context);
  await files.store.dirty(files.session.id);
  const ticket = await files.store.beginSave(files.session.id);
  await saved(files, ticket);
  assert.deepEqual(await readFile(files.original), await readFile(files.edited));
  assert.equal(files.store.status(files.session.id).pending, false);
});

test('a conflicting original survives and the complete edited version remains recoverable', async context => {
  const files = await fixture(context);
  await files.store.dirty(files.session.id);
  const ticket = await files.store.beginSave(files.session.id);
  await writeFile(files.original, 'Mudança feita em outro aplicativo');
  await assert.rejects(saved(files, ticket), { code: 'CONFLICT' });
  assert.equal(await readFile(files.original, 'utf8'), 'Mudança feita em outro aplicativo');
  assert.deepEqual(await readFile(files.store.recoveryPath(files.session.id)), await readFile(files.edited));
  assert.equal(files.store.status(files.session.id).pending, true);
});

test('late save replies cannot clear changes made after the request', async context => {
  const files = await fixture(context);
  await files.store.dirty(files.session.id);
  const ticket = await files.store.beginSave(files.session.id);
  await files.store.dirty(files.session.id);
  await saved(files, ticket);
  assert.equal(files.store.status(files.session.id).pending, true);
});

test('a late force-save cannot overwrite a final save', async context => {
  const files = await fixture(context);
  await files.store.dirty(files.session.id);
  const ticket = await files.store.beginSave(files.session.id);
  await saved(files, undefined, 2);
  const older = await docx(files.root, 'older.docx', 'Versão velha');
  await files.store.accept(files.session.id, files.session.key, {
    key: files.session.key, status: 6, filetype: 'docx', userdata: JSON.stringify(ticket),
  }, await readFile(older));
  assert.deepEqual(await readFile(files.original), await readFile(files.edited));
});

test('restarting the bridge preserves the document identity and recovery', async context => {
  const files = await fixture(context);
  await files.store.dirty(files.session.id);
  await saved(files, await files.store.beginSave(files.session.id));
  const restarted = new SessionStore({ root: join(files.root, 'data') });
  await restarted.init();
  const reopened = await restarted.open(files.original);
  assert.equal(reopened.id, files.session.id);
  assert.equal(reopened.path, files.session.path);
  assert.deepEqual(await readFile(restarted.recoveryPath(reopened.id)), await readFile(files.edited));
});

test('HTML and a wrong output format cannot replace an office document', async context => {
  const files = await fixture(context);
  const before = await readFile(files.original);
  const ticket = await files.store.beginSave(files.session.id);
  await assert.rejects(files.store.accept(files.session.id, files.session.key, {
    key: files.session.key, status: 6, filetype: 'docx', userdata: JSON.stringify(ticket),
  }, Buffer.from('<html>erro</html>')));
  assert.deepEqual(await readFile(files.original), before);
  await assert.rejects(files.store.accept(files.session.id, files.session.key, {
    key: files.session.key, status: 2, filetype: 'xlsx',
  }, await readFile(files.edited)));
  assert.deepEqual(await readFile(files.original), before);
});

test('callbacks from a different editing key are rejected', async context => {
  const files = await fixture(context);
  await assert.rejects(files.store.accept(files.session.id, 'wrong-key', {
    key: 'wrong-key', status: 2, filetype: 'docx',
  }, await readFile(files.edited)), { code: 'STALE_SESSION' });
});

test('a conflict can preserve newer edits and a recovery copy resolves pending changes', async context => {
  const files = await fixture(context);
  await files.store.dirty(files.session.id);
  const first = await files.store.beginSave(files.session.id);
  await writeFile(files.original, 'Versão externa');
  await assert.rejects(saved(files, first), { code: 'CONFLICT' });
  await files.store.dirty(files.session.id);
  const latest = await docx(files.root, 'latest.docx', 'Edição posterior ao conflito');
  files.edited = latest;
  const second = await files.store.beginSave(files.session.id);
  await assert.rejects(saved(files, second), { code: 'CONFLICT' });
  assert.deepEqual(await readFile(files.store.recoveryPath(files.session.id)), await readFile(latest));
  const copy = join(files.root, 'Recuperação escolhida.docx');
  await files.store.copyRecovery(files.session.id, copy);
  assert.deepEqual(await readFile(copy), await readFile(latest));
  assert.equal(await readFile(files.original, 'utf8'), 'Versão externa');
  assert.equal(files.store.status(files.session.id).pending, false);
  await saved(files, undefined, 2);
  assert.equal(files.store.status(files.session.id).closed, true);
  assert.equal(await readFile(files.original, 'utf8'), 'Versão externa');
});

test('once conflicted, a later save does not silently resume overwriting the original', async context => {
  const files = await fixture(context);
  const baseline = await readFile(files.original);
  await files.store.dirty(files.session.id);
  const first = await files.store.beginSave(files.session.id);
  await writeFile(files.original, 'Versão externa');
  await assert.rejects(saved(files, first), { code: 'CONFLICT' });
  await writeFile(files.original, baseline);
  const retry = await files.store.beginSave(files.session.id);
  await assert.rejects(saved(files, retry), { code: 'CONFLICT' });
  assert.deepEqual(await readFile(files.original), baseline);
});

test('a repeated older callback cannot replace the newest conflict recovery', async context => {
  const files = await fixture(context);
  await files.store.dirty(files.session.id);
  const first = await files.store.beginSave(files.session.id);
  await writeFile(files.original, 'Versão externa');
  await assert.rejects(saved(files, first));
  const older = await readFile(files.edited);
  files.edited = await docx(files.root, 'latest.docx', 'Recuperação mais recente');
  await files.store.dirty(files.session.id);
  await assert.rejects(saved(files, await files.store.beginSave(files.session.id)));
  await files.store.accept(files.session.id, files.session.key, {
    key: files.session.key, status: 6, filetype: 'docx', userdata: JSON.stringify(first),
  }, older);
  assert.deepEqual(await readFile(files.store.recoveryPath(files.session.id)), await readFile(files.edited));
});

test('a final conflict recovery survives an older force-save arriving before the recovery copy', async context => {
  const files = await fixture(context);
  await files.store.dirty(files.session.id);
  const ticket = await files.store.beginSave(files.session.id);
  const older = await readFile(files.edited);
  files.edited = await docx(files.root, 'final.docx', 'Recuperação final');
  await writeFile(files.original, 'Versão externa');
  await files.store.dirty(files.session.id);
  await assert.rejects(saved(files, undefined, 2));
  await files.store.accept(files.session.id, files.session.key, {
    key: files.session.key, status: 6, filetype: 'docx', userdata: JSON.stringify(ticket),
  }, older);
  assert.deepEqual(await readFile(files.store.recoveryPath(files.session.id)), await readFile(files.edited));
});

test('a process killed after receiving recovery bytes can recover them after restart', { timeout: 20000 }, async context => {
  const files = await fixture(context);
  const bulk = join(files.root, 'bulk.bin');
  await writeFile(bulk, Buffer.alloc(48 * 1024 * 1024, 65));
  await promisify(execFile)('/usr/bin/zip', ['-q', '-0', files.edited, 'bulk.bin'], { cwd: files.root });
  await files.store.dirty(files.session.id);
  const ticket = await files.store.beginSave(files.session.id);
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    import { SessionStore } from ${JSON.stringify(new URL('../server/sessions.mjs', import.meta.url).href)};
    import { readFile } from 'node:fs/promises';
    const store = new SessionStore({ root: ${JSON.stringify(join(files.root, 'data'))} });
    await store.init();
    await store.accept(${JSON.stringify(files.session.id)}, ${JSON.stringify(files.session.key)},
      ${JSON.stringify({ key: files.session.key, status: 6, filetype: 'docx', userdata: JSON.stringify(ticket) })},
      await readFile(${JSON.stringify(files.edited)}));
  `], { stdio: 'ignore' });
  context.after(() => child.kill('SIGKILL'));
  const watcher = watch(join(files.root, 'data', files.session.id), (event, name) => {
    if (event === 'rename' && /^recovery-[a-f0-9-]+\.docx$/.test(String(name))) child.kill('SIGKILL');
  });
  context.after(() => watcher.close());
  const exit = await new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
  watcher.close();
  assert.equal(exit.signal, 'SIGKILL');
  const restarted = new SessionStore({ root: join(files.root, 'data') });
  await restarted.init();
  assert.deepEqual(await readFile(restarted.recoveryPath(files.session.id)), await readFile(files.edited));
  assert.deepEqual(await readFile(files.original), await readFile(files.edited));
  assert.equal(restarted.status(files.session.id).pending, false);
});

async function durableStage(context) {
  const files=await fixture(context);
  await files.store.dirty(files.session.id);
  const ticket=await files.store.beginSave(files.session.id);
  const bytes=await readFile(files.edited);
  const {createHash}=await import('node:crypto');
  const candidate={name:'recovery-staged.docx',hash:createHash('sha256').update(bytes).digest('hex'),version:ticket.version,sequence:ticket.sequence,final:false};
  await writeFile(join(files.store.directory(files.session),candidate.name),bytes);
  files.store.promoteCandidate(files.session,candidate);
  await files.store.persist(files.session);
  return files;
}
test('restart completes a validated staged replacement and clears the dead request',async context=>{
  const files=await durableStage(context), restarted=new SessionStore({root:join(files.root,'data')});
  await restarted.init();
  assert.deepEqual(await readFile(files.original),await readFile(files.edited));
  assert.equal(restarted.status(files.session.id).pending,false);
  assert.equal(restarted.get(files.session.id).inflight,null);
  assert.equal(restarted.get(files.session.id).stage,null);
});
test('restart never overwrites an external edit while resuming a staged save',async context=>{
  const files=await durableStage(context);await writeFile(files.original,'Mudança externa durante a parada');
  const restarted=new SessionStore({root:join(files.root,'data')});await restarted.init();
  assert.equal(await readFile(files.original,'utf8'),'Mudança externa durante a parada');
  assert.equal(restarted.status(files.session.id).error.code,'CONFLICT');
  assert.equal(restarted.get(files.session.id).inflight,null);
  assert.deepEqual(await readFile(restarted.recoveryPath(files.session.id)),await readFile(files.edited));
});
test('a no-changes response after restart cannot confirm edits whose bytes were never received',async context=>{
  const files=await fixture(context);await files.store.dirty(files.session.id);await files.store.beginSave(files.session.id);
  const restarted=new SessionStore({root:join(files.root,'data')});await restarted.init();
  const ticket=await restarted.beginSave(files.session.id);
  await assert.rejects(restarted.noChanges(files.session.id,ticket),{code:'NO_CONFIRMED_SNAPSHOT'});
  assert.equal(restarted.get(files.session.id).committed,0);
});
