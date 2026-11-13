import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';

async function page({ respond, openEditor = false, failEngineScript = false, engineScriptStalls = false, bridgeSignal = AbortSignal } = {}) {
  const source = await readFile(new URL('../public/app.mjs', import.meta.url), 'utf8');
  const prefix = source.slice(0, source.indexOf('\nif (!id) {'));
  const elements = new Map(), timers = new Map(), requests = [], editors = [];
  let sequence = 0;
  let clock = 0;
  const element = id => {
    if (!elements.has(id)) elements.set(id, { hidden: true, dataset: {}, classList: { toggle() {} } });
    return elements.get(id);
  };
  const context = createContext({
    document: { getElementById: element, body: { classList: { toggle() {} } },
      createElement: () => ({ remove() {} }), head: { append: script => {
        if (failEngineScript) script.onerror();
        else if (!engineScriptStalls) script.onload();
      } } },
    location: { href: 'http://localhost:4351/?document=fixture' }, URL, AbortSignal: bridgeSignal,
    window: { addEventListener() {} },
    DocsAPI: { DocEditor: class {
      constructor(_id, config) { this.config = config; editors.push(this); }
      destroyEditor() { this.destroyed = true; }
    } },
    Date: class extends Date { static now() { return clock; } },
    setTimeout: (callback, milliseconds) => {
      if (milliseconds < 2000) { queueMicrotask(() => { clock += milliseconds; callback(); }); return ++sequence; }
      const id = ++sequence; timers.set(id, callback); return id;
    },
    clearTimeout: id => timers.delete(id),
    setInterval() {},
    fetch: async (path, options) => {
      requests.push(path);
      const result = respond ? await respond(path, options) : { pending: path.endsWith('/dirty'), saving: false };
      return { ok: typeof result.error !== 'string', json: async () => ({ id: 'fixture', error: null, recovery: false, lastSavedAt: '2026-10-27T00:00:00Z', ...result }) };
    },
  });
  const fireTimers = async () => {
    for (const [id, callback] of [...timers]) { timers.delete(id); await callback(); }
    await new Promise(resolve => setImmediate(resolve));
  };
  const startup = openEditor ? runInContext(`(async () => { ${source}\nreturn { leave, refresh, close: window.onlyofficeDesktop }; })()`, context) : null;
  const api = engineScriptStalls ? {} : startup ? await startup
    : runInContext(prefix + '\nstate = { id: "fixture", pending: true, saving: false, error: null }; documentReady = true; ({ scheduleSave, saveOriginal });', context);
  return { ...api, context, requests, fireTimers, editors, element, startup };
}

test('an autosave timer does not issue another save after an explicit save confirmed the original', async () => {
  const f = await page();
  f.scheduleSave();
  await f.saveOriginal();
  await f.fireTimers();
  assert.equal(f.requests.filter(path => path.endsWith('/save')).length, 1);
});

test('a bridge that stalls during save releases close without destroying the editor, then allows retry', async () => {
  const result = configured('old-key');
  result.state.pending = true;
  const controllers = [];
  let stalledSave;
  let attempt = 0;
  const f = await page({
    openEditor: true,
    bridgeSignal: { timeout() {
      const controller = new AbortController();
      controllers.push(controller);
      return controller.signal;
    } },
    respond: (path, options) => {
      if (path.endsWith('/config')) return result;
      assert.ok(path.endsWith('/save'));
      if (++attempt > 1) return { pending: false, saving: false };
      assert.ok(options.signal, 'The save request must have a cancellation signal');
      return new Promise((_, reject) => {
        stalledSave = options.signal;
        stalledSave.addEventListener('abort', () => reject(stalledSave.reason), { once: true });
      });
    },
  });
  const [editor] = f.editors;
  editor.config.events.onDocumentReady();
  const close = f.leave();
  const rejection = assert.rejects(close, /serviço local/i);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(stalledSave);
  controllers.find(controller => controller.signal === stalledSave).abort(new DOMException('Timeout', 'TimeoutError'));
  await rejection;
  assert.equal(editor.destroyed, undefined);
  assert.equal(f.element('save').disabled, false);
  await f.leave();
  assert.equal(editor.destroyed, true);
});

test('a later pending edit still receives its autosave after an explicit save', async () => {
  const f = await page();
  await f.saveOriginal();
  runInContext('state.pending = true;', f.context);
  f.scheduleSave();
  await f.fireTimers();
  assert.equal(f.requests.filter(path => path.endsWith('/save')).length, 2);
});

test('unregistered changes are not skipped merely because the previous server state was saved', async () => {
  const f = await page();
  await f.saveOriginal();
  runInContext('unregisteredChanges = true;', f.context);
  f.scheduleSave();
  await f.fireTimers();
  assert.equal(f.requests.filter(path => path.endsWith('/dirty')).length, 1);
  assert.equal(f.requests.filter(path => path.endsWith('/save')).length, 2);
});

test('an edit made during an explicit save is saved after the first snapshot completes', async () => {
  let releaseFirstSave;
  const firstResponse = new Promise(resolve => { releaseFirstSave = resolve; });
  let saves = 0;
  const f = await page({ respond: async path => {
    if (path.endsWith('/save')) {
      saves += 1;
      if (saves === 1) { await firstResponse; return { pending: true, saving: true }; }
      return { pending: false, saving: false };
    }
    return { pending: true, saving: path.endsWith('/dirty') };
  } });
  const firstSave = f.saveOriginal();
  runInContext('registerChanges(); scheduleSave();', f.context);
  await new Promise(resolve => setImmediate(resolve));
  releaseFirstSave();
  await firstSave;
  await f.fireTimers();
  assert.equal(saves, 2);
});

const configured = key => ({
  config: { document: { key }, editorConfig: {} }, engineOrigin: 'http://localhost:8102',
  state: { pending: false, saving: false, error: null },
});

test('a repeated startup version request replaces the editor once after native assembly finishes', async () => {
  let attempts = 0;
  const f = await page({ openEditor: true, respond: path => {
    if (!path.includes('?')) return configured('old-key');
    return ++attempts === 1 ? { error: 'EDITOR_FINISHING' } : configured('fresh-key');
  } });
  const [first] = f.editors;
  const request = first.config.events.onRequestRefreshFile;
  await Promise.all([request(), request()]);
  assert.equal(attempts, 2);
  assert.equal(f.editors.length, 2);
  assert.equal(first.destroyed, true);
  assert.equal(f.editors[1].config.document.key, 'fresh-key');
});

test('a failed startup refresh keeps its error visible and permits leaving a clean session', async () => {
  const f = await page({ openEditor: true, respond: path => {
    if (path.endsWith('/config')) return configured('old-key');
    if (path.endsWith('/state')) return configured('old-key').state;
    return { error: 'UNAVAILABLE', message: 'Motor indisponível.' };
  } });
  const [first] = f.editors;
  await first.config.events.onRequestRefreshFile();
  await f.refresh();
  assert.equal(f.element('message').textContent, 'Motor indisponível.');
  await f.leave();
  assert.equal(first.destroyed, true);
});

test('a failed engine script can be closed and reopened from the file list', async () => {
  const f = await page({ openEditor: true, failEngineScript: true, respond: path =>
    path.endsWith('/config') ? configured('old-key') : configured('old-key').state });
  assert.equal(f.close.getCloseState().ready, true);
  assert.match(f.element('message').textContent, /motor do ONLYOFFICE não está disponível/);
  await f.leave();
  assert.equal(f.context.location.href, '/');
  assert.equal(f.requests.some(path => path.endsWith('/save')), false);
});

test('configuration and bridge failure can close a page that never created an editor', async () => {
  const f = await page({ openEditor: true, respond: () => { throw Error('Ponte indisponível'); } });
  assert.equal(f.close.getCloseState().ready, true);
  await f.close.prepareToQuit();
  assert.equal(f.editors.length, 0);
});

test('when the engine never finishes loading its script, the startup timeout permits leaving', async () => {
  const f = await page({ openEditor: true, engineScriptStalls: true,
    respond: path => path.endsWith('/config') ? configured('old-key') : configured('old-key').state });
  await new Promise(resolve => setImmediate(resolve));
  await f.fireTimers();
  const close = runInContext('window.onlyofficeDesktop;', f.context);
  assert.equal(close.getCloseState().ready, true);
  await f.startup;
  await close.prepareToQuit();
  assert.equal(f.editors.length, 0);
});

test('a fatal startup error stays visible after refresh and permits closing a clean editor', async () => {
  const f = await page({ openEditor: true, respond: path =>
    path.endsWith('/config') ? configured('old-key') : configured('old-key').state });
  const [editor] = f.editors;
  editor.config.events.onError({ data: { errorCode: -4, errorDescription: 'Arquivo indisponível' } });
  await f.refresh();
  assert.match(f.element('message').textContent, /Arquivo indisponível/);
  assert.equal(f.close.getCloseState().ready, true);
  await f.leave();
  assert.equal(editor.destroyed, true);
});

test('a fatal startup error does not bypass an unsuccessful save of pending changes', async () => {
  const result = configured('old-key');
  result.state.pending = true;
  const f = await page({ openEditor: true, respond: path => path.endsWith('/config')
    ? result : { error: 'UNAVAILABLE', message: 'Não foi possível salvar.' } });
  const [editor] = f.editors;
  editor.config.events.onError({ data: { errorCode: -4 } });
  assert.equal(f.close.getCloseState().pending, true);
  await assert.rejects(f.leave(), /Não foi possível salvar/);
  assert.equal(editor.destroyed, undefined);
});

test('a verified recovery copy permits immediate close after an original conflict', async () => {
  const pending = { ...configured('old-key').state, pending: true, version: 2, recoveryVersion: 2,
    recovery: true, error: { message: 'Original alterado externamente.' } };
  const f = await page({ openEditor: true, respond: path => {
    if (path.endsWith('/config')) return { ...configured('old-key'), state: pending };
    if (path.endsWith('/recover')) return { path: '/tmp/recovery.docx', state: { ...pending, pending: false } };
    assert.ok(path.endsWith('/state'), 'Do not retry an already recovered conflicting save');
    return pending;
  } });
  f.editors[0].config.events.onDocumentReady();
  await f.element('recover').onclick();
  assert.equal(f.close.getCloseState().pending, false);
  await f.leave();
  assert.equal(f.editors[0].destroyed, true);
});
