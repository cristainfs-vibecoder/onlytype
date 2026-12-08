import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles('bin/onlyoffice-files');
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink, realpath, rename, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { docx } from './helpers.mjs';
import { createApp } from '../server/app.mjs';
import { SessionStore } from '../server/sessions.mjs';

const execute = promisify(execFile);
const { Templates } = await import('../server/templates.mjs').catch(() => ({}));
const templateType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml';
const documentType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';

async function fixture(context, text = 'Modelo preservado') {
  assert.equal(typeof Templates, 'function', 'O catálogo de modelos precisa existir');
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-templates-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const folder = join(root, 'Modelos');
  await mkdir(folder);
  const matrix = await docx(folder, 'Padrão Scopel.dotx', text);
  const { stdout } = await execute('/usr/bin/unzip', ['-p', matrix, '\\[Content_Types\\].xml']);
  await writeFile(join(root, '[Content_Types].xml'), stdout.replace(documentType, templateType));
  await execute('/usr/bin/zip', ['-q', matrix, '[Content_Types].xml'], { cwd: root });
  const templates = new Templates({ root: join(root, 'data'), folder });
  return { root, folder, matrix, templates };
}

test('editing a nested model connects the original DOTX without a destination or a new document', { skip }, async context => {
  const files = await fixture(context);
  await mkdir(join(files.folder, 'Subpasta'));
  const original = join(files.folder, 'Subpasta', 'Matriz.dotx');
  const bytes = await readFile(files.matrix);
  await writeFile(original, bytes);
  await symlink(files.matrix, join(files.folder, 'Atalho.dotx'));
  const app = await createApp({ root: join(files.root, 'app'), templatesFolder: files.folder, jwtSecret: 'engine-secret', secret: 'local-secret' });
  await app.listen(0);
  context.after(() => new Promise(resolve => app.server.close(resolve)));
  const endpoint = `${app.origin}/api/templates/edit`;
  const headers = { authorization: 'Bearer local-secret', 'content-type': 'application/json' };
  const edit = (id, requestHeaders = headers) => fetch(endpoint, { method: 'POST', headers: requestHeaders, body: JSON.stringify({ id }) });
  assert.equal((await edit('Subpasta/Matriz.dotx', { 'content-type': 'application/json' })).status, 401);
  assert.equal((await edit('Subpasta/Matriz.dotx', { ...headers, origin: 'http://evil.invalid' })).status, 403);
  for (const id of ['../Fora.dotx', 'Atalho.dotx', 'Sumiu.dotx', original]) {
    assert.notEqual((await edit(id)).status, 200);
  }
  assert.equal(app.store.sessions.size, 0);
  const response = await edit('Subpasta/Matriz.dotx');
  assert.equal(response.status, 200);
  const opened = await response.json();
  assert.equal(await realpath(app.store.get(opened.id).path), await realpath(original));
  assert.equal(app.store.get(opened.id).extension, 'dotx');
  assert.equal(opened.url, `${app.origin}/?document=${opened.id}`);
  const configResponse = await fetch(`${app.origin}/api/documents/${opened.id}/config`, { headers });
  const { config } = await configResponse.json();
  assert.equal(config.document.fileType, 'dotx');
  assert.equal(config.documentType, 'word');
  assert.deepEqual(await readFile(original), bytes);
  assert.deepEqual(await readdir(join(files.folder, 'Subpasta')), ['Matriz.dotx']);
});

test('DOTX saves preserve the template type and reject DOCX bytes before replacing the matrix', { skip }, async context => {
  const files = await fixture(context);
  const store = new SessionStore({ root: join(files.root, 'sessions') });
  await store.init();
  const session = await store.open(files.matrix);
  const before = await readFile(files.matrix);
  const doc = await docx(files.root, 'Documento.docx', 'Não é uma matriz');
  await store.dirty(session.id);
  let ticket = await store.beginSave(session.id);
  await assert.rejects(store.accept(session.id, session.key, { key: session.key, status: 6, filetype: 'dotx', userdata: JSON.stringify(ticket) }, await readFile(doc)), { code: 'FORMAT' });
  assert.deepEqual(await readFile(files.matrix), before);
  const editedFiles = await fixture(context, 'Matriz alterada');
  const edited = await readFile(editedFiles.matrix);
  assert.notDeepEqual(edited, before);
  ticket = await store.beginSave(session.id);
  await store.accept(session.id, session.key, { key: session.key, status: 6, filetype: 'dotx', userdata: JSON.stringify(ticket) }, edited);
  assert.equal(store.status(session.id).pending, false);
  const resumed = new SessionStore({ root: join(files.root, 'sessions') });
  await resumed.init();
  const reopened = await resumed.open(files.matrix);
  assert.equal(reopened.extension, 'dotx');
  assert.deepEqual(await readFile(files.matrix), edited);
  await resumed.dirty(reopened.id);
  ticket = await resumed.beginSave(reopened.id);
  await writeFile(files.matrix, before);
  await assert.rejects(resumed.accept(reopened.id, reopened.key, { key: reopened.key, status: 6, filetype: 'dotx', userdata: JSON.stringify(ticket) }, edited), { code: 'CONFLICT' });
  assert.deepEqual(await readFile(files.matrix), before);
  assert.deepEqual(await readFile(resumed.recoveryPath(reopened.id)), edited);
});

test('only actual DOTX matrices are listed, and changes in the folder appear on refresh', async context => {
  const files = await fixture(context);
  await writeFile(join(files.folder, 'cópia.docx'), 'não listar');
  await writeFile(join(files.folder, 'Normal.dotm'), 'não listar');
  await writeFile(join(files.folder, '~$Padrão.dotx'), 'temporário');
  await symlink(files.matrix, join(files.folder, 'atalho.dotx'));
  const catalog = await files.templates.list();
  assert.deepEqual(catalog.templates, [{ id: 'Padrão Scopel.dotx', name: 'Padrão Scopel' }]);
  await writeFile(join(files.folder, 'Novo.dotx'), await readFile(files.matrix));
  assert.equal((await files.templates.list()).templates.length, 2);
});

test('the catalog navigates immediate subfolders with relative template identities', async context => {
  const files = await fixture(context);
  await mkdir(join(files.folder, 'Trabalhista', 'Recursos'), { recursive: true });
  await mkdir(join(files.folder, 'Cível'));
  await mkdir(join(files.folder, '.oculta'));
  await symlink(files.root, join(files.folder, 'Atalho'));
  await writeFile(join(files.folder, 'Trabalhista', 'Padrão Scopel.dotx'), await readFile(files.matrix));
  const root = await files.templates.list();
  assert.equal(root.directory, '');
  assert.deepEqual(root.folders, [{ id: 'Cível', name: 'Cível' }, { id: 'Trabalhista', name: 'Trabalhista' }]);
  const nested = await files.templates.list('Trabalhista');
  assert.equal(nested.directory, 'Trabalhista');
  assert.deepEqual(nested.templates, [{ id: 'Trabalhista/Padrão Scopel.dotx', name: 'Padrão Scopel' }]);
  assert.deepEqual(nested.folders, [{ id: 'Trabalhista/Recursos', name: 'Recursos' }]);
  assert.deepEqual((await files.templates.list('Trabalhista/Recursos')).templates, []);
});

test('navigation cannot leave the selected root or follow directory shortcuts', async context => {
  const files = await fixture(context);
  await mkdir(join(files.folder, 'Real'));
  await symlink(files.root, join(files.folder, 'Fora'));
  await symlink(join(files.folder, 'Real'), join(files.folder, 'Dentro'));
  for (const directory of ['..', '../Modelos', '/tmp', 'Real/..', 'Real//Sub', 'Fora', 'Dentro', '.oculta', 'Real\0']) {
    await assert.rejects(files.templates.list(directory), undefined, directory);
  }
  const target = join(files.root, 'fora.docx');
  await assert.rejects(files.templates.create({ id: 'Fora/Modelos/Padrão Scopel.dotx', path: target }));
  await assert.rejects(readFile(target), { code: 'ENOENT' });
});

test('a nested matrix can be previewed and copied without modifying it or its namesake at root', { skip }, async context => {
  const files = await fixture(context);
  await mkdir(join(files.folder, 'Cível'));
  const nested = join(files.folder, 'Cível', 'Padrão Scopel.dotx');
  const rootBefore = await readFile(files.matrix);
  await writeFile(nested, Buffer.concat([rootBefore, Buffer.from('matriz da subpasta')]));
  const original = await readFile(nested);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');
  files.templates.renderPreview = async source => { assert.deepEqual(await readFile(source), original); return png; };
  assert.deepEqual(await files.templates.preview('Cível/Padrão Scopel.dotx'), png);
  const target = join(files.root, 'Peça da subpasta.docx');
  await files.templates.create({ id: 'Cível/Padrão Scopel.dotx', path: target });
  const { stdout } = await execute('/usr/bin/unzip', ['-p', target, '\\[Content_Types\\].xml']);
  assert.ok(stdout.includes(documentType));
  assert.deepEqual(await readFile(nested), original);
  assert.deepEqual(await readFile(files.matrix), rootBefore);
});

test('choosing the template root survives restart without losing the work folder', async context => {
  const files = await fixture(context);
  const chosen = join(files.root, 'Outra pasta');
  await mkdir(chosen);
  await writeFile(join(chosen, 'Novo.dotx'), await readFile(files.matrix));
  await files.templates.setWorkFolder(files.root);
  await files.templates.setTemplateFolder(chosen);
  await files.templates.setWorkFolder(chosen);
  const resumed = new Templates({ root: join(files.root, 'data'), folder: files.folder });
  const catalog = await resumed.list();
  assert.equal(catalog.folder, await realpath(chosen));
  assert.equal(catalog.workFolder, await realpath(chosen));
  assert.deepEqual(catalog.templates, [{ id: 'Novo.dotx', name: 'Novo' }]);
  await assert.rejects(resumed.setTemplateFolder(files.matrix));
  assert.equal((await resumed.list()).folder, await realpath(chosen));
});

test('HTTP browsing and root selection remain authenticated and connect a nested DOCX', { skip }, async context => {
  const files = await fixture(context);
  const selected = join(files.root, 'Escolhida');
  await mkdir(join(selected, 'Subpasta'), { recursive: true });
  await writeFile(join(selected, 'Subpasta', 'Modelo.dotx'), await readFile(files.matrix));
  const app = await createApp({ root: join(files.root, 'app'), templatesFolder: files.folder, jwtSecret: 'engine-secret', secret: 'local-secret' });
  await app.listen(0);
  context.after(() => new Promise(resolve => app.server.close(resolve)));
  const headers = { authorization: 'Bearer local-secret', 'content-type': 'application/json' };
  const endpoint = `${app.origin}/api/templates/folder`;
  assert.equal((await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: selected }) })).status, 401);
  assert.equal((await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify({ path: selected }) })).status, 200);
  const response = await fetch(`${app.origin}/api/templates?directory=Subpasta`, { headers });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).templates, [{ id: 'Subpasta/Modelo.dotx', name: 'Modelo' }]);
  assert.equal((await fetch(`${app.origin}/api/templates?directory=..`, { headers })).status, 400);
  const created = await fetch(`${app.origin}/api/templates/create`, { method: 'POST', headers,
    body: JSON.stringify({ id: 'Subpasta/Modelo.dotx', path: join(files.root, 'Nova.docx') }) });
  assert.equal(created.status, 200);
  assert.equal(app.store.get((await created.json()).id).extension, 'docx');
});

test('replacing the selected root with a shortcut does not redirect the catalog', async context => {
  const files = await fixture(context);
  await files.templates.setTemplateFolder(files.folder);
  await rename(files.folder, join(files.root, 'Movida'));
  await symlink(join(files.root, 'Movida'), files.folder);
  await assert.rejects(files.templates.list(), { code: 'PATH' });
  await assert.rejects(files.templates.preview('Padrão Scopel.dotx'), { code: 'PATH' });
  await assert.rejects(files.templates.create({ id: 'Padrão Scopel.dotx', path: join(files.root, 'desviado.docx') }), { code: 'PATH' });
  await assert.rejects(readFile(join(files.root, 'desviado.docx')), { code: 'ENOENT' });
});

test('concurrent preference updates preserve both the template root and the work folder', async context => {
  const files = await fixture(context);
  const chosen = join(files.root, 'Escolhida');
  await mkdir(chosen);
  await Promise.all([files.templates.setTemplateFolder(chosen), files.templates.setWorkFolder(files.root)]);
  const resumed = new Templates({ root: join(files.root, 'data'), folder: files.folder });
  const catalog = await resumed.list();
  assert.equal(catalog.folder, await realpath(chosen));
  assert.equal(catalog.workFolder, await realpath(files.root));
});

test('creating a DOCX changes only the package type and never modifies the matrix or overwrites a destination', { skip }, async context => {
  const files = await fixture(context);
  const before = await readFile(files.matrix);
  const destination = join(files.root, 'Peça nova.docx');
  const result = await files.templates.create({ id: 'Padrão Scopel.dotx', path: destination });
  assert.equal(await realpath(result.path), await realpath(destination));
  assert.deepEqual(await readFile(files.matrix), before);
  const { stdout: listing } = await execute('/usr/bin/unzip', ['-Z1', files.matrix]);
  for (const entry of listing.trim().split('\n').filter(entry => !entry.endsWith('/'))) {
    const pattern = entry.replaceAll('[', '\\[').replaceAll(']', '\\]');
    const source = (await execute('/usr/bin/unzip', ['-p', files.matrix, pattern], { encoding: 'buffer' })).stdout;
    const created = (await execute('/usr/bin/unzip', ['-p', destination, pattern], { encoding: 'buffer' })).stdout;
    if (entry === '[Content_Types].xml') assert.equal(created.toString(), source.toString().replace(templateType, documentType));
    else assert.deepEqual(created, source);
  }
  await assert.rejects(files.templates.create({ id: 'Padrão Scopel.dotx', path: destination }), { code: 'EXISTS' });
  await assert.rejects(files.templates.create({ id: '../Padrão Scopel.dotx', path: join(files.root, 'fora.docx') }));
  await assert.rejects(files.templates.create({ id: 'Padrão Scopel.dotx', path: files.matrix }));
  assert.deepEqual(await readFile(files.matrix), before);
});

test('the work folder survives restart and an invalid matrix creates no document', { skip }, async context => {
  const files = await fixture(context);
  await files.templates.setWorkFolder(files.root);
  const resumed = new Templates({ root: join(files.root, 'data'), folder: files.folder });
  assert.equal((await resumed.list()).workFolder, await realpath(files.root));
  await writeFile(join(files.folder, 'Inválido.dotx'), 'Não é Office');
  const target = join(files.root, 'inválido.docx');
  await assert.rejects(resumed.create({ id: 'Inválido.dotx', path: target }));
  await assert.rejects(readFile(target), { code: 'ENOENT' });
  await assert.rejects(resumed.setWorkFolder(files.matrix));
});

test('a DOCX disguised as a matrix and signed or macro-enabled packages are not silently converted', { skip }, async context => {
  const files = await fixture(context);
  await docx(files.folder, 'Disfarçado.dotx', 'Documento comum');
  await assert.rejects(files.templates.create({ id: 'Disfarçado.dotx', path: join(files.root, 'disfarçado.docx') }), { code: 'TEMPLATE' });
  for (const entry of ['_xmlsignatures/signature.xml', 'word/vbaProject.bin']) {
    const signed = join(files.folder, 'Protegido.dotx');
    await writeFile(signed, await readFile(files.matrix));
    const source = join(files.root, entry);
    await mkdir(join(source, '..'), { recursive: true });
    await writeFile(source, 'componente protegido');
    await execute('/usr/bin/zip', ['-q', signed, entry], { cwd: files.root });
    await assert.rejects(files.templates.create({ id: 'Protegido.dotx', path: join(files.root, 'protegido.docx') }), { code: 'TEMPLATE' });
    await assert.rejects(readFile(join(files.root, 'protegido.docx')), { code: 'ENOENT' });
  }
});

test('the authenticated HTTP workflow creates and connects a new DOCX without opening the DOTX as an original', { skip }, async context => {
  const files = await fixture(context);
  const app = await createApp({ root: join(files.root, 'app'), templatesFolder: files.folder, jwtSecret: 'engine-secret', secret: 'local-secret' });
  await app.listen(0);
  context.after(() => new Promise(resolve => app.server.close(resolve)));
  const headers = { authorization: 'Bearer local-secret', 'content-type': 'application/json' };
  assert.equal((await fetch(`${app.origin}/api/templates`)).status, 401);
  const catalog = await fetch(`${app.origin}/api/templates`, { headers });
  assert.equal(catalog.status, 200);
  assert.equal((await catalog.json()).templates.length, 1);
  const folder = await fetch(`${app.origin}/api/work-folder`, { method: 'POST', headers, body: JSON.stringify({ path: files.root }) });
  assert.equal(folder.status, 200);
  const destination = join(files.root, 'Novo documento.docx');
  const created = await fetch(`${app.origin}/api/templates/create`, { method: 'POST', headers,
    body: JSON.stringify({ id: 'Padrão Scopel.dotx', path: destination }) });
  assert.equal(created.status, 200);
  const result = await created.json();
  assert.equal(await realpath(result.path), await realpath(destination));
  assert.equal(result.pending, false);
  assert.ok(result.url.includes(`?document=${result.id}`));
  assert.equal(app.store.get(result.id).extension, 'docx');
  assert.equal(app.store.sessions.size, 1);
  assert.equal((await fetch(`${app.origin}/api/templates/create`, { method: 'POST', headers: { ...headers, origin: 'https://outside.example' },
    body: JSON.stringify({ id: 'Padrão Scopel.dotx', path: join(files.root, 'outro.docx') }) })).status, 403);
});

test('a removed original with pending edits cannot be replaced by a new document from a template', { skip }, async context => {
  const files = await fixture(context);
  const app = await createApp({ root: join(files.root, 'app'), templatesFolder: files.folder, jwtSecret: 'engine-secret', secret: 'local-secret' });
  await app.listen(0);
  context.after(() => new Promise(resolve => app.server.close(resolve)));
  const destination = await docx(files.root, 'Peça anterior.docx', 'Anterior');
  const session = await app.store.open(destination);
  await app.store.dirty(session.id);
  await rm(destination);
  const response = await fetch(`${app.origin}/api/templates/create`, { method: 'POST',
    headers: { authorization: 'Bearer local-secret', 'content-type': 'application/json' },
    body: JSON.stringify({ id: 'Padrão Scopel.dotx', path: destination }) });
  assert.equal(response.status, 409, JSON.stringify(await response.json()));
  await assert.rejects(readFile(destination), { code: 'ENOENT' });
  assert.equal(app.store.status(session.id).pending, true);
});

test('shutdown remains blocked until a newly created DOCX has been connected to its session', { skip }, async context => {
  const files = await fixture(context);
  const app = await createApp({ root: join(files.root, 'app'), templatesFolder: files.folder, jwtSecret: 'engine-secret', secret: 'local-secret' });
  await app.listen(0);
  context.after(() => { app.server.closeAllConnections(); return new Promise(resolve => app.server.close(resolve)); });
  let release;
  let entered;
  const active = new Promise(resolve => { entered = resolve; });
  const waiting = new Promise(resolve => { release = resolve; });
  const originalOpen = app.store.open.bind(app.store);
  app.store.open = async path => { entered(); await waiting; return originalOpen(path); };
  const headers = { authorization: 'Bearer local-secret', 'content-type': 'application/json' };
  const creation = fetch(`${app.origin}/api/templates/create`, { method: 'POST', headers, signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ id: 'Padrão Scopel.dotx', path: join(files.root, 'nova.docx') }) });
  try {
    // A failed creation can return before store.open; do not wait forever for it.
    await Promise.race([active, creation.then(response => {
      assert.fail(`Template creation returned ${response.status} before opening its session`);
    })]);
    const shutdown = await fetch(`${app.origin}/api/shutdown`, { method: 'POST', headers, signal: AbortSignal.timeout(10000) });
    assert.equal(shutdown.status, 409);
  } finally { release(); }
  assert.equal((await creation).status, 200);
});

test('an open clean session reserves its path against template creation even if the file was removed', { skip }, async context => {
  const files = await fixture(context);
  const app = await createApp({ root: join(files.root, 'app'), templatesFolder: files.folder, jwtSecret: 'engine-secret', secret: 'local-secret' });
  await app.listen(0);
  context.after(() => new Promise(resolve => app.server.close(resolve)));
  const destination = await docx(files.root, 'Peça aberta.docx', 'Ainda aberta');
  const session = await app.store.open(destination);
  await rm(destination);
  assert.equal(app.store.status(session.id).pending, false);
  const response = await fetch(`${app.origin}/api/templates/create`, { method: 'POST',
    headers: { authorization: 'Bearer local-secret', 'content-type': 'application/json' },
    body: JSON.stringify({ id: 'Padrão Scopel.dotx', path: destination }) });
  assert.equal(response.status, 409, JSON.stringify(await response.json()));
  await assert.rejects(readFile(destination), { code: 'ENOENT' });
});
