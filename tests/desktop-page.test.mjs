import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { DocumentWorkspace, downloadFormats } from '../public/document-workspace.mjs';

async function page({ dirty = false, pending = false, busy = false, cacheDirty = false, saving = false, connected = true, ready = true, editorReady = true, error = false, recoveredCopy = false, failSave = false, failOpen = false } = {}) {
  const elements = new Map();
  const node = () => ({ hidden: true, classList: { toggle() {}, add() {} }, dataset: {}, style: {},
    setAttribute() {}, addEventListener() {}, append() {}, remove() {}, scrollIntoView() {}, focus() {},
  });
  const element = id => {
    if (!elements.has(id)) elements.set(id, node());
    return elements.get(id);
  };
  let notifiedReady = false, saves = 0, current;
  const presented = [], opened = [];
  const frame = {};
  const window = { addEventListener() {}, webkit: { messageHandlers: { desktopReady: { postMessage() {
    assert.equal(typeof window.onlyofficeDesktop?.openDocument, 'function');
    notifiedReady = true;
  } }, desktopOpen: { postMessage(value) { presented.push(value); } } } } };
  const origin = 'http://127.0.0.1:4319';
  const location = { origin, href: origin + '/' };
  const state = { pending: dirty || pending || cacheDirty || saving || error && !recoveredCopy, ready: ready && editorReady, busy: false };
  const source = await readFile(new URL('../public/app.mjs', import.meta.url), 'utf8');
  const prefix = source.replace(/^import .*;$/gm, '').split('native?.desktopReady?.postMessage(null);')[0];
  runInNewContext(prefix + '\nnative?.desktopReady?.postMessage(null);\nglobalThis.start = () => present({url: location.origin + "/?document=12345678-1234-1234-1234-123456789abc", title: "Documento.docx"}); globalThis.busy = () => { templateBusy = true; };', current = {
    window, document: { getElementById: element, body: node(), documentElement: node(), createElement: node, createElementNS: node },
    location, history: { replaceState(_, __, url) { location.href = url.href; } }, URL, AbortSignal, setTimeout, clearTimeout,
    DocumentWorkspace, downloadFormats,
    createDocumentSession: () => ({
      start() {},
      setVisible() {},
      getCloseState: () => state,
      async readyToClose() {
        if (state.busy) throw Error('Aguarde a exportação antes de fechar.');
        if (!state.ready) throw Error('Aguarde o documento terminar de abrir.');
        if (state.pending && !error) { saves++; if (failSave) throw Error('Conflito no original'); }
        if (error && !recoveredCopy) throw Error('Original em conflito');
      },
    }),
    fetch: async (url, options) => {
      opened.push({ url, body: JSON.parse(options.body), saves });
      return { ok: !failOpen, json: async () => failOpen ? { message: 'Arquivo indisponível' } : { url: origin + '/?document=next', title: 'Outro.docx' } };
    },
  });
  current.start();
  if (busy) current.busy();
  const initial = location.href;
  return { window, opened, presented, location, initial, saves: () => saves, notifiedReady };
}

test('the native readiness event is sent only after the file-opening bridge exists', async () => {
  const f = await page();
  assert.equal(f.notifiedReady, true);
});

test('native numbered shortcuts select tabs in bar order and ignore positions without a tab', async () => {
  const f = await page({ dirty: true });
  const desktop = f.window.onlyofficeDesktop;
  const second = '22345678-1234-1234-1234-123456789abc';
  const third = '32345678-1234-1234-1234-123456789abc';
  for (const id of [second, third]) desktop.present({ url: new URL('?document=' + id, f.initial).href, title: id });
  await desktop.selectTabAtPosition(2);
  assert.equal(new URL(f.location.href).searchParams.get('document'), second);
  await desktop.selectTabAtPosition(9);
  assert.equal(new URL(f.location.href).searchParams.get('document'), second);
  await desktop.selectTabAtPosition(1);
  assert.equal(f.location.href, f.initial);
  assert.equal(f.saves(), 0);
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


test('Finder opens another session independently of the current document and its save state', async () => {
  const f = await page({ dirty: true, failSave: true });
  assert.equal(typeof f.window.onlyofficeDesktop.openDocument, 'function');
  const opened = await f.window.onlyofficeDesktop.openDocument('/tmp/Cópia com espaços.docx');
  assert.equal(opened.url, 'http://127.0.0.1:4319/?document=next');
  assert.equal(opened.title, 'Outro.docx');
  assert.equal(f.opened.length, 1);
  assert.equal(f.opened[0].saves, 0);
  assert.equal(f.opened[0].body.path, '/tmp/Cópia com espaços.docx');
  assert.equal(f.location.href, f.initial);
});

test('the desktop file picker presents the new session without navigating or saving the current window', async () => {
  const f = await page({ pending: true, failSave: true });
  const picking = f.window.onlyofficeDesktop.chooseDocument();
  await Promise.resolve();
  assert.equal(f.window.onlyofficeDesktop.getCloseState().busy, true);
  await f.window.onlyofficeDesktop.chooseDocument();
  await picking;
  assert.equal(f.window.onlyofficeDesktop.getCloseState().busy, false);
  assert.equal(f.opened.length, 1);
  assert.equal(f.opened[0].url, '/api/choose');
  assert.equal(f.saves(), 0);
  assert.equal(f.presented.length, 1);
  assert.equal(f.presented[0].title, 'Outro.docx');
  assert.equal(f.location.href, f.initial);
});

test('Finder opening returns an error without navigating when the requested file cannot open', async () => {
  const f = await page({ failOpen: true });
  await assert.rejects(f.window.onlyofficeDesktop.openDocument('/tmp/absent.docx'), /Arquivo indisponível/);
});


test('received configuration alone does not make a loading editor safe to close', async () => {
  const f = await page({ ready: true, editorReady: false });
  assert.equal(f.window.onlyofficeDesktop.getCloseState().ready, false);
  await assert.rejects(f.window.onlyofficeDesktop.prepareToQuit(), /terminar de abrir/);
});


test('an original conflict stays protected until a recovery copy is explicitly saved', async () => {
  const failed = await page({ error: true });
  assert.equal(failed.window.onlyofficeDesktop.getCloseState().pending, true);
  await assert.rejects(failed.window.onlyofficeDesktop.prepareToQuit(), /Original em conflito/);
  const recovered = await page({ error: true, recoveredCopy: true });
  assert.equal(recovered.window.onlyofficeDesktop.getCloseState().pending, false);
  await recovered.window.onlyofficeDesktop.prepareToQuit();
});
