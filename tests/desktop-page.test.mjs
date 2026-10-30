import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

async function page({ dirty = false, pending = false, busy = false, cacheDirty = false, saving = false, connected = true, ready = true, editorReady = true, error = false, recoveredCopy = false, failSave = false, failOpen = false } = {}) {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, { classList: { toggle() {} }, hidden: true });
    return elements.get(id);
  };
  let notifiedReady = false;
  const window = { addEventListener() {}, webkit: { messageHandlers: { desktopReady: { postMessage() {
    assert.equal(typeof window.onlyofficeDesktop?.openDocument, 'function');
    notifiedReady = true;
  } } } } };
  let saves = 0;
  const opened = [];
  const source = await readFile(new URL('../public/app.mjs', import.meta.url), 'utf8');
  // Exercise the production module without initiating editor loading or template I/O.
  const prefix = source.slice(0, source.indexOf('\nif (!id) {'));
  const run = prefix + `\ndocumentReady = ${editorReady}; recoveryCopied = ${recoveredCopy}; state = ${ready ? `{ pending: ${pending}, saving: false, error: ${error ? '{ message: "Original em conflito" }' : 'null'} }` : 'undefined'}; cacheDirty = ${cacheDirty}; saving = ${saving ? 'Promise.resolve()' : 'undefined'}; connectionError = ${!connected}; unregisteredChanges = ${dirty}; templateBusy = ${busy};\n` +
    `saveOriginal = async () => { saves(); ${failSave ? "throw new Error('Conflito no original');" : 'state.pending = false; unregisteredChanges = false;'} };`;
  runInNewContext(run, {
    window, document: { getElementById: element, body: { classList: { toggle() {} } } },
    location: { href: 'http://127.0.0.1:4319/?document=fictitious' }, URL, setTimeout, clearTimeout,
    saves: () => saves++,
    fetch: async (url, options) => { opened.push({ url, body: JSON.parse(options.body), saves }); return { ok: !failOpen, json: async () => failOpen ? { message: 'Arquivo indisponível' } : { url: 'http://127.0.0.1:4319/?document=next' } }; },
  });
  return { window, opened, saves: () => saves, notifiedReady };
}

test('the native readiness event is sent only after the file-opening bridge exists', async () => {
  const f = await page();
  assert.equal(f.notifiedReady, true);
});

test('desktop quit waits for unregistered edits to be saved before allowing unload', async () => {
  const f = await page({ dirty: true });
  assert.equal(typeof f.window.onlyofficeDesktop?.prepareToQuit, 'function');
  await f.window.onlyofficeDesktop.prepareToQuit();
  assert.equal(f.saves(), 1);
});

test('desktop quit leaves the current editor intact when saving fails', async () => {
  const f = await page({ pending: true, failSave: true });
  assert.equal(typeof f.window.onlyofficeDesktop?.prepareToQuit, 'function');
  await assert.rejects(f.window.onlyofficeDesktop.prepareToQuit(), /Conflito no original/);
});

test('desktop quit refuses to unload while a native template operation is in progress', async () => {
  const f = await page({ busy: true });
  assert.equal(typeof f.window.onlyofficeDesktop?.prepareToQuit, 'function');
  await assert.rejects(f.window.onlyofficeDesktop.prepareToQuit(), /Conclua ou cancele/);
  assert.equal(f.saves(), 0);
});

test('close status is a read-only snapshot and distinguishes saved text from pending edits', async () => {
  for (const [options, pending] of [[{}, false], [{ dirty: true }, true], [{ pending: true }, true]]) {
    const f = await page(options);
    assert.equal(typeof f.window.onlyofficeDesktop.getCloseState, 'function');
    const state = f.window.onlyofficeDesktop.getCloseState();
    assert.equal(state.pending, pending);
    assert.equal(state.ready, true);
    assert.equal(state.busy, false);
    assert.equal(f.saves(), 0, 'Consultar fechamento não grava nem apaga o documento');
  }
});

test('close status preserves a pending file operation for the native cancel path', async () => {
  const f = await page({ busy: true });
  assert.equal(f.window.onlyofficeDesktop.getCloseState().busy, true);
  assert.equal(f.saves(), 0);
});

test('close status includes unsent editor changes and an in-flight save', async () => {
  for (const options of [{ cacheDirty: true }, { saving: true }]) {
    const f = await page(options);
    assert.equal(f.window.onlyofficeDesktop.getCloseState().pending, true);
    assert.equal(f.saves(), 0);
  }
});

test('a saved document can close when the bridge has already stopped', async () => {
  const f = await page({ connected: false });
  assert.equal(f.window.onlyofficeDesktop.getCloseState().pending, false);
  await f.window.onlyofficeDesktop.prepareToQuit();
  assert.equal(f.saves(), 0);
});

test('an incompletely opened document cannot be mistaken for a saved document', async () => {
  const f = await page({ ready: false });
  assert.equal(f.window.onlyofficeDesktop.getCloseState().ready, false);
  await assert.rejects(f.window.onlyofficeDesktop.prepareToQuit(), /terminar de abrir/);
});


test('Finder opening preserves the current document before creating the next session', async () => {
  const f = await page({ dirty: true });
  assert.equal(typeof f.window.onlyofficeDesktop.openDocument, 'function');
  const url = await f.window.onlyofficeDesktop.openDocument('/tmp/Cópia com espaços.docx');
  assert.equal(url, 'http://127.0.0.1:4319/?document=next');
  assert.equal(f.opened.length, 1);
  assert.equal(f.opened[0].saves, 1);
  assert.equal(f.opened[0].body.path, '/tmp/Cópia com espaços.docx');
});

test('Finder opening never creates a session when current preservation fails or is busy', async () => {
  for (const options of [{ pending: true, failSave: true }, { busy: true }, { ready: false }]) {
    const f = await page(options);
    await assert.rejects(f.window.onlyofficeDesktop.openDocument('/tmp/next.docx'));
    assert.equal(f.opened.length, 0);
  }
});

test('Finder opening returns an error without navigating when the requested file cannot open', async () => {
  const f = await page({ failOpen: true });
  await assert.rejects(f.window.onlyofficeDesktop.openDocument('/tmp/absent.docx'), /Arquivo indisponível/);
});


test('received configuration alone does not make a loading editor safe to close or replace', async () => {
  const f = await page({ ready: true, editorReady: false });
  assert.equal(f.window.onlyofficeDesktop.getCloseState().ready, false);
  await assert.rejects(f.window.onlyofficeDesktop.prepareToQuit(), /terminar de abrir/);
  await assert.rejects(f.window.onlyofficeDesktop.openDocument('/tmp/next.docx'), /terminar de abrir/);
  assert.equal(f.opened.length, 0);
});


test('an original conflict stays protected until a recovery copy is explicitly saved', async () => {
  const failed = await page({ error: true });
  assert.equal(failed.window.onlyofficeDesktop.getCloseState().pending, true);
  await assert.rejects(failed.window.onlyofficeDesktop.prepareToQuit(), /Original em conflito/);
  const recovered = await page({ error: true, recoveredCopy: true });
  assert.equal(recovered.window.onlyofficeDesktop.getCloseState().pending, false);
  await recovered.window.onlyofficeDesktop.prepareToQuit();
});
