import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles('bin/onlyoffice-files');
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { docx, pdf } from './helpers.mjs';
import { sign } from '../server/security.mjs';
import { FontSync } from '../server/fonts.mjs';
const { createApp } = await import('../server/app.mjs').catch(() => ({}));

test('JSON requests reject null, arrays and primitive values before operating on files', async context => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-json-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const app = await createApp({ root, jwtSecret: 'engine-secret', secret: 'local-secret' });
  await app.listen(0);
  context.after(() => new Promise(resolve => app.server.close(resolve)));
  const headers = { authorization: 'Bearer local-secret', 'content-type': 'application/json' };
  for (const value of [null, [], 0, true, 'original.docx']) {
    const response = await fetch(`${app.origin}/api/open`, { method: 'POST', headers, body: JSON.stringify(value) });
    assert.equal(response.status, 400, `Invalid JSON request shape: ${JSON.stringify(value)}`);
    assert.equal((await response.json()).error, 'JSON');
  }
  for (const endpoint of ['templates/folder', 'work-folder', 'templates/create']) {
    const response = await fetch(`${app.origin}/api/${endpoint}`, { method: 'POST', headers, body: 'null' });
    assert.equal(response.status, 400, endpoint);
    assert.equal((await response.json()).error, 'JSON');
  }
  assert.equal(app.store.sessions.size, 0);
});

test('Finder reveal uses the connected original, requires authentication and does not save or edit it', { skip }, async context => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-reveal-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const original = await docx(root, 'original.docx', 'Preservado');
  const before = await readFile(original);
  let revealed;
  const app = await createApp({ root: join(root, 'data'), jwtSecret: 'engine-secret', secret: 'local-secret',
    revealFile: async path => { revealed = path; } });
  await app.listen(0);
  context.after(() => new Promise(resolve => app.server.close(resolve)));
  const session = await app.store.open(original);
  await app.store.dirty(session.id);
  const endpoint = `${app.origin}/api/documents/${session.id}/reveal`;
  const headers = { authorization: 'Bearer local-secret', 'content-type': 'application/json' };
  assert.equal((await fetch(endpoint, { method: 'POST' })).status, 401);
  assert.equal((await fetch(endpoint, { method: 'POST', headers: { ...headers, origin: 'https://outside.example' } })).status, 403);
  assert.equal(revealed, undefined);
  const response = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify({ path: '/tmp/not-the-original.docx' }) });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { revealed: true });
  assert.equal(revealed, session.path);
  assert.deepEqual(await readFile(original), before);
  assert.equal(app.store.status(session.id).pending, true);
  assert.equal((await fetch(`${app.origin}/api/documents/missing/reveal`, { method: 'POST', headers })).status, 404);
});

test('the download route saves the native PDF beside the original without replacing existing files', { skip }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-export-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const original = await docx(root, 'original.docx', 'Documento fictício');
  const bytes = pdf();
  let output = Buffer.from('%PDF-1.4\n');
  let requests = 0;
  const engine = createServer((request, response) => { requests++; response.end(output); });
  await new Promise(resolve => engine.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => engine.close(resolve)));
  const engineOrigin = `http://127.0.0.1:${engine.address().port}`;
  const app = await createApp({ root: join(root, 'data'), engineOrigin, jwtSecret: 'engine-secret', secret: 'local-secret' });
  await app.listen(0);
  t.after(() => new Promise(resolve => app.server.close(resolve)));
  const { id, key } = await app.store.open(original);
  const auth = { authorization: 'Bearer local-secret' };
  const exportFile = (url, headers = auth) => fetch(`${app.origin}/api/documents/${id}/export`, {
    method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ url, format: 'pdf' }),
  });
  const file = `${engineOrigin}/cache/files/data/${key}_123/output.pdf/original.pdf?md5=signed`;
  const before = await readFile(original);
  await writeFile(join(root, 'original.pdf'), 'preserve existing export');
  assert.equal((await exportFile(file, {})).status, 401);
  assert.equal((await exportFile(file.replace(key, 'different'))).status, 400);
  assert.equal((await exportFile('https://example.com/other.pdf')).status, 400);
  assert.equal(requests, 0);
  const invalid = await exportFile(file);
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).error, 'FORMAT');
  await assert.rejects(readFile(join(root, 'original (1).pdf')), { code: 'ENOENT' });
  output = bytes;
  const result = await exportFile(file);
  assert.equal(result.status, 200);
  const { filename, path } = await result.json();
  assert.equal(filename, 'original (1).pdf');
  assert.equal(path, join(root, filename));
  assert.deepEqual(await readFile(path), bytes);
  assert.equal(await readFile(join(root, 'original.pdf'), 'utf8'), 'preserve existing export');
  assert.deepEqual(await readFile(original), before);
  assert.equal(requests, 2);
});

test('HTTP integration authenticates callbacks and saves bytes in the chosen original', { skip }, async context => {
  assert.equal(typeof createApp, 'function', 'O serviço HTTP precisa existir');
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-http-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const original = await docx(root, 'original.docx', 'Inicial');
  const edited = await docx(root, 'alterado.docx', 'Editado');
  const result = await readFile(edited);
  const engine = createServer((request, response) => { response.end(result); });
  await new Promise(resolve => engine.listen(0, '127.0.0.1', resolve));
  context.after(() => new Promise(resolve => engine.close(resolve)));
  const engineOrigin = `http://127.0.0.1:${engine.address().port}`;
  const app = await createApp({ root: join(root, 'data'), engineOrigin, jwtSecret: 'engine-secret', secret: 'local-secret' });
  await app.listen(0);
  context.after(() => new Promise(resolve => app.server.close(resolve)));
  const auth = { authorization: 'Bearer local-secret', 'content-type': 'application/json' };
  const theme = await fetch(`${app.origin}/dark.css`);
  assert.equal(theme.status, 200);
  assert.match(theme.headers.get('content-type'), /text\/css/);
  assert.match(await theme.text(), /color-scheme:dark/);
  const denied = await fetch(`${app.origin}/api/open`, { method: 'POST', headers: { ...auth, origin: 'https://attacker.example' }, body: JSON.stringify({ path: original }) });
  assert.equal(denied.status, 403);
  const opened = await fetch(`${app.origin}/api/open`, { method: 'POST', headers: auth, body: JSON.stringify({ path: original }) });
  assert.equal(opened.status, 200);
  const { id } = await opened.json();
  const configured = await fetch(`${app.origin}/api/documents/${id}/config`, { headers: auth });
  const { config } = await configured.json();
  assert.equal(config.document.permissions.download, true, 'A exportação nativa precisa estar disponível');
  assert.equal(config.editorConfig.customization.uiTheme, 'theme-dark');
  assert.equal(config.editorConfig.customization.unit, 'pt');
  assert.equal(config.editorConfig.customization.zoom, -2, 'O documento abre em Ajustar à largura');
  assert.equal(config.editorConfig.customization.compactHeader, true);
  assert.equal(config.editorConfig.customization.toolbarHideFileName, true);
  assert.equal(config.document.permissions.print, true);
  const session = app.store.get(id);
  await app.store.dirty(id);
  const ticket = await app.store.beginSave(id);
  const callback = new URL(config.editorConfig.callbackUrl);
  const endpoint = `${app.origin}${callback.pathname}${callback.search}`;
  const body = { key: config.document.key, status: 6, filetype: 'docx', forcesavetype: 0,
    url: `${engineOrigin}/cache/files/result.docx`, userdata: JSON.stringify(ticket), users: ['local'] };
  const unsigned = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.notEqual(unsigned.status, 200);
  const accepted = await fetch(endpoint, { method: 'POST', headers: {
    'content-type': 'application/json', authorization: `Bearer ${sign({ payload: body }, 'engine-secret')}`,
  }, body: JSON.stringify(body) });
  assert.deepEqual(await accepted.json(), { error: 0 });
  assert.deepEqual(await readFile(original), result);
  const badURL = { ...body, url: 'http://169.254.169.254/latest/meta-data' };
  const rejected = await fetch(endpoint, { method: 'POST', headers: {
    'content-type': 'application/json', authorization: `Bearer ${sign({ payload: badURL }, 'engine-secret')}`,
  }, body: JSON.stringify(badURL) });
  assert.deepEqual(await rejected.json(), { error: 1 });
  assert.equal(session.path, original);
  await writeFile(original, 'Versão externa intocável');
  await app.store.dirty(id);
  const recoveryTicket = await app.store.beginSave(id);
  const conflictBody = { ...body, userdata: JSON.stringify(recoveryTicket) };
  const conflict = await fetch(endpoint, { method: 'POST', headers: {
    'content-type': 'application/json', authorization: `Bearer ${sign({ payload: conflictBody }, 'engine-secret')}`,
  }, body: JSON.stringify(conflictBody) });
  assert.deepEqual(await conflict.json(), { error: 1 });
  const recoveryPath = join(root, 'Recuperação.docx');
  const recovered = await fetch(`${app.origin}/api/documents/${id}/recover`, {
    method: 'POST', headers: auth, body: JSON.stringify({ path: recoveryPath }),
  });
  assert.equal(recovered.status, 200);
  const recoveredBody = await recovered.json();
  assert.equal(recoveredBody.path.normalize(), recoveryPath.normalize());
  assert.equal(recoveredBody.state.pending, false);
  assert.equal(recoveredBody.state.version, recoveredBody.state.recoveryVersion);
  assert.deepEqual(await readFile(recoveryPath), result);
  assert.equal(await readFile(original, 'utf8'), 'Versão externa intocável');
  const resumed = await fetch(`${app.origin}/api/documents/${id}/config`, { headers: auth });
  assert.equal(resumed.status, 200, 'A recuperação deve continuar acessível quando o original externo não pode ser aberto');
});

test('opening and resuming await font sync without modifying the original document', { skip }, async context => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-font-http-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const original = await docx(root, 'original.docx', 'Sem alteração');
  const before = await readFile(original);
  let calls = 0;
  const sequence = [];
  const font = join(root, 'Fonte.otf');
  await writeFile(font, 'fonte-ficticia');
  let revision = '';
  const fonts = new FontSync({ root: join(root, 'fonts'), discover: async () => { calls += 1; sequence.push('fonts'); return [font]; },
    engine: { revision: async () => revision, install: async plan => { revision = plan.revision; } },
    onChange: async () => { await Promise.resolve(); sequence.push('header'); } });
  const app = await createApp({ root: join(root, 'data'), jwtSecret: 'engine-secret', secret: 'local-secret', fonts });
  await app.listen(0);
  context.after(() => new Promise(resolve => app.server.close(resolve)));
  const headers = { authorization: 'Bearer local-secret', 'content-type': 'application/json' };
  const opened = await fetch(`${app.origin}/api/open`, { method: 'POST', headers, body: JSON.stringify({ path: original }) });
  assert.equal(opened.status, 200);
  const { id } = await opened.json();
  const config = await fetch(`${app.origin}/api/documents/${id}/config`, { headers });
  assert.equal(config.status, 200);
  assert.equal(calls, 1);
  assert.deepEqual(sequence, ['fonts', 'header']);
  fonts.state.syncing = true;
  const shutdown = await fetch(`${app.origin}/api/shutdown`, { method: 'POST', headers });
  assert.equal(shutdown.status, 409);
  assert.equal((await shutdown.json()).error, 'FONT_SYNC_ACTIVE');
  assert.deepEqual(await readFile(original), before);
});
