import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';

async function page({ respond, downloadResult, confirmDiscard, openEditor = false, hidden = false, failEngineScript = false, engineScriptStalls = false, bridgeSignal = AbortSignal } = {}) {
  const source = (await readFile(new URL('../public/document-session.mjs', import.meta.url), 'utf8'))
    .replace('export function', 'function')
    .replace('return { start,', 'return { start, refresh, scheduleSave, setState: values => { if (values.state) state = values.state; if (values.ready) documentReady = true; if (values.unregistered) unregisteredChanges = true; }, noteChanges: () => { registerChanges(); scheduleSave(); },');
  const timers = new Map(), requests = [], editors = [], downloads = [];
  const listeners = new Map(), frame = {};
  let sequence = 0, clock = 0, view, focusCount = 0;
  const polls = new Map();
  const pane = { hidden, firstElementChild: { id: 'test-editor' }, querySelector: () => ({ contentWindow: frame }), remove() {} };
  const context = createContext({
    window: { addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name) },
    URL, AbortSignal: bridgeSignal,
    DocsAPI: { DocEditor: class {
      constructor(_id, config) { this.config = config; editors.push(this); }
      destroyEditor() { this.destroyed = true; }
      downloadAs(format) { this.requestedFormat = format; this.downloadAttempts = (this.downloadAttempts || 0) + 1; }
    } },
    Date: class extends Date { static now() { return clock; } },
    setTimeout: (callback, milliseconds) => {
      if (milliseconds === 3000) { const id = ++sequence; polls.set(id, callback); return id; }
      if (milliseconds < 2000) { queueMicrotask(() => { clock += milliseconds; callback(); }); return ++sequence; }
      const id = ++sequence; timers.set(id, callback); return id;
    },
    clearTimeout(id) { timers.delete(id); polls.delete(id); },
    options: {
      id: 'fixture', pane, confirmDiscard,
      onUpdate: next => { view = next; },
      onFocus: () => { focusCount++; },
      onDownload: (...details) => { downloads.push(details); return downloadResult ? downloadResult(...details) : { filename: 'Saida.pdf' }; },
      loadEngine: () => {
        if (failEngineScript) throw Error('O motor do ONLYOFFICE não está disponível.');
        if (engineScriptStalls) return new Promise((_, reject) =>
          timers.set(++sequence, () => reject(Error('O motor do ONLYOFFICE não está disponível.'))));
      },
      async api(resource, body) {
        const path = '/api/' + resource.replace('?theme=dark&', '?').replace('?theme=dark', '');
        requests.push(path);
        const signal = bridgeSignal.timeout(20000);
        let result;
        try { result = respond ? await respond(path, { signal, body }) : { pending: path.endsWith('/dirty'), saving: false }; }
        catch (error) { if (signal.aborted) throw Error('O serviço local demorou a responder.'); throw error; }
        if (typeof result.error === 'string') throw Object.assign(Error(result.message || result.error), { code: result.error });
        return { id: 'fixture', error: null, recovery: false, lastSavedAt: '2026-10-27T00:00:00Z', ...result };
      },
    },
  });
  const session = runInContext(source + '\ncreateDocumentSession(options);', context);
  const startup = openEditor ? session.start() : null;
  if (!openEditor) session.setState({ state: { id: 'fixture', pending: true, saving: false, error: null }, ready: true });
  else if (!engineScriptStalls) await startup;
  const fireTimers = async () => {
    for (const [id, callback] of [...timers]) { timers.delete(id); await callback(); }
    await new Promise(resolve => setImmediate(resolve));
  };
  return { ...session, requests, fireTimers, editors, downloads, startup, view: () => view,
    pendingPolls: () => polls.size,
    async poll() {
      for (const [id, callback] of [...polls]) {
        polls.delete(id);
        callback();
      }
      await new Promise(resolve => setImmediate(resolve));
    },
    notifyPdf(status, { source = frame, origin = 'http://localhost:8102' } = {}) {
      listeners.get('message')?.({ origin, source, data: { type: 'onlyoffice-pdf-export', status } });
    },
    notifyFocus({ source = frame, origin = 'http://localhost:8102' } = {}) {
      listeners.get('message')?.({ origin, source, data: { type: 'onlyoffice-document-focus' } });
    },
    focusCount: () => focusCount,
    leave: async () => { await session.readyToClose(); session.destroy(); },
    close: { getCloseState: session.getCloseState, prepareToQuit: session.readyToClose },
  };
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
  assert.equal(f.view().saving, false);
  await f.leave();
  assert.equal(editor.destroyed, true);
});

test('a later pending edit still receives its autosave after an explicit save', async () => {
  const f = await page();
  await f.saveOriginal();
  f.setState({ state: { pending: true } });
  f.scheduleSave();
  await f.fireTimers();
  assert.equal(f.requests.filter(path => path.endsWith('/save')).length, 2);
});

test('unregistered changes are not skipped merely because the previous server state was saved', async () => {
  const f = await page();
  await f.saveOriginal();
  f.setState({ unregistered: true });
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
  f.noteChanges();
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

test('the PDF shortcut asks the current DocEditor for PDF and waits for its native download event', async () => {
  const f = await page({ openEditor: true, respond: () => configured('editor-key') });
  const editor = f.editors[0];
  editor.config.events.onDocumentReady();
  f.download('pdf');
  assert.equal(editor.requestedFormat, 'pdf');
  assert.equal(f.getCloseState().busy, true);
  await assert.rejects(f.readyToClose(), /exportação/);
  const result = { url: 'http://localhost:8102/cache/files/x/Saida.pdf', fileType: 'pdf' };
  await editor.config.events.onDownloadAs({ data: result });
  assert.deepEqual(f.downloads, [[result, 'pdf']]);
  assert.match(f.view().exportNotice, /Saida\.pdf/);
  assert.equal(f.getCloseState().busy, false);
});

test('PDF pagination from another editor does not block closing the current tab', async () => {
  const f = await page({ openEditor: true, respond: () => configured('editor-key') });
  f.editors[0].config.events.onDocumentReady();
  f.notifyPdf('waiting', { source: {} });
  f.notifyPdf('waiting', { origin: 'http://localhost:443' });
  assert.equal(f.getCloseState().busy, false);
  f.notifyPdf('waiting');
  assert.equal(f.getCloseState().busy, true);
  f.notifyPdf('ready', { source: {} });
  assert.equal(f.getCloseState().busy, true);
  f.notifyPdf('ready');
  await f.readyToClose();
});

test('pane focus is accepted only from the session editor on the engine origin', async () => {
  const f = await page({ openEditor: true, respond: () => configured('editor-key') });
  f.editors[0].config.events.onDocumentReady();
  f.notifyFocus({ source: {} });
  f.notifyFocus({ origin: 'http://localhost:443' });
  assert.equal(f.focusCount(), 0);
  f.notifyFocus();
  assert.equal(f.focusCount(), 1);
  await f.leave();
  f.notifyFocus();
  assert.equal(f.focusCount(), 1);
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
  assert.equal(f.view().message, 'Motor indisponível.');
  await f.leave();
  assert.equal(first.destroyed, true);
});

test('a failed engine script can be closed and reopened from the file list', async () => {
  const f = await page({ openEditor: true, failEngineScript: true, respond: path =>
    path.endsWith('/config') ? configured('old-key') : configured('old-key').state });
  assert.equal(f.close.getCloseState().ready, true);
  assert.match(f.view().message, /motor do ONLYOFFICE não está disponível/);
  await f.leave();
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
  const close = f.close;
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
  assert.match(f.view().message, /Arquivo indisponível/);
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
  await f.recover();
  assert.equal(f.close.getCloseState().pending, false);
  await f.leave();
  assert.equal(f.editors[0].destroyed, true);
});

test('a clean hidden document stops polling and resumes on display', async () => {
  const setup = configured('editor-key');
  const f = await page({ openEditor: true, hidden: true,
    respond: path => path.endsWith('/config') ? setup : setup.state });
  f.editors[0].config.events.onDocumentReady();
  assert.equal(f.pendingPolls(), 0);
  f.setVisible(true);
  assert.equal(f.pendingPolls(), 1);
  await f.poll();
  assert.equal(f.requests.filter(path => path.endsWith('/state')).length, 1);
  f.setVisible(false);
  assert.equal(f.pendingPolls(), 0);
  await f.leave();
});

test('a slow state check stays alone across a hide and show, and stops after close', async () => {
  const setup = configured('editor-key');
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  const f = await page({ openEditor: true,
    respond: path => path.endsWith('/config') ? setup : waiting });
  f.editors[0].config.events.onDocumentReady();
  assert.equal(f.pendingPolls(), 1);
  await f.poll();
  f.setVisible(false);
  f.setVisible(true);
  assert.equal(f.pendingPolls(), 0);
  await f.poll();
  assert.equal(f.requests.filter(path => path.endsWith('/state')).length, 1);
  await f.leave();
  release(setup.state);
  await f.poll();
  assert.equal(f.pendingPolls(), 0);
});

test('a hidden edited document keeps checking for the engine save and stops once clean', async () => {
  const setup = configured('editor-key');
  const pending = { ...setup.state, pending: true };
  const f = await page({ openEditor: true, hidden: true, respond: path => {
    if (path.endsWith('/config')) return setup;
    if (path.endsWith('/save')) return setup.state;
    return pending;
  }});
  const events = f.editors[0].config.events;
  events.onDocumentReady();
  events.onDocumentStateChange({ data: true });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.pendingPolls(), 1);
  events.onDocumentStateChange({ data: false });
  await f.poll();
  await f.fireTimers();
  assert.equal(f.requests.filter(path => path.endsWith('/save')).length, 1);
  assert.equal(f.pendingPolls(), 0);
  await f.leave();
});

test('saving requests new bytes once when the editor returns an invalid document', async () => {
  for (const recovers of [true, false]) {
    let saves = 0;
    const f = await page({ respond: path => {
      assert.ok(path.endsWith('/save'));
      saves++;
      return saves === 2 && recovers ? { pending: false, saving: false } : {
        pending: true, saving: false, error: { code: 'FORMAT', message: 'Arquivo inválido' },
      };
    } });
    if (recovers) await f.saveOriginal();
    else await assert.rejects(f.saveOriginal(), /original|inválido/i);
    assert.equal(saves, 2);
    assert.equal(f.getCloseState().pending, !recovers);
  }
});

test('an invalid export triggers a new native export once and releases the document after failure', async () => {
  for (const recovers of [true, false]) {
    let received = 0;
    const f = await page({ openEditor: true, respond: () => configured('editor-key'), downloadResult: () => {
      if (++received === 1 || !recovers) throw Object.assign(Error('PDF inválido'), { code: 'FORMAT' });
      return { filename: 'Saida.pdf' };
    } });
    const [editor] = f.editors;
    editor.config.events.onDocumentReady();
    f.download('pdf');
    await editor.config.events.onDownloadAs({ data: { url: 'first' } });
    assert.equal(editor.downloadAttempts, 2);
    assert.equal(f.getCloseState().busy, true);
    // The new request can produce new bytes at the same native URL.
    await editor.config.events.onDownloadAs({ data: { url: 'first' } });
    assert.equal(editor.downloadAttempts, 2);
    assert.equal(f.getCloseState().busy, false);
    if (recovers) assert.match(f.view().exportNotice, /Saida\.pdf/);
    else assert.match(f.view().message, /PDF|arquivo/i);
  }
});

test('recovery regenerates a damaged copy and reuses the chosen destination', async () => {
  const conflict = { code: 'CONFLICT', message: 'Original alterado externamente.' };
  const pending = { pending: true, saving: false, version: 2, recoveryVersion: 2, recovery: true, error: conflict };
  let regenerated = false;
  let destination;
  const f = await page({ openEditor: true, respond: (path, { body }) => {
    if (path.endsWith('/config')) return { ...configured('old-key'), state: pending };
    if (path.endsWith('/save')) { regenerated = true; return pending; }
    if (path.endsWith('/recover')) {
      if (!regenerated) {
        assert.equal(body.path, undefined);
        throw Object.assign(Error('Cópia incompleta'), { code: 'RECOVERY_INVALID', path: '/tmp/recovery.docx' });
      }
      destination = body.path;
      return { path: destination, state: { ...pending, pending: false } };
    }
    return regenerated ? pending : { ...pending, recoveryInvalid: f.requests.some(p => p.endsWith('/recover')) };
  } });
  f.editors[0].config.events.onDocumentReady();
  await f.recover();
  assert.equal(destination, '/tmp/recovery.docx');
  assert.equal(f.getCloseState().pending, false);
});

test('closing after failed generation lets the user keep editing or discard with explicit consent', async () => {
  for (const confirm of [false, true]) {
    let discards = 0;
    const pending = { pending: true, saving: false, version: 2, error: { code: 'NO_CONFIRMED_SNAPSHOT', message: 'ainda pendente' } };
    const f = await page({ openEditor: true, confirmDiscard: () => confirm, respond: (path, { body }) => {
      if (path.endsWith('/config')) return { ...configured('old-key'), state: pending };
      if (path.endsWith('/save')) return pending;
      assert.ok(path.endsWith('/discard'));
      assert.equal(body.key, 'old-key');
      assert.equal(body.version, 2);
      discards++;
      return { pending: false };
    } });
    f.editors[0].config.events.onDocumentReady();
    if (confirm) await f.leave();
    else await assert.rejects(f.leave());
    assert.equal(discards, Number(confirm));
    assert.equal(Boolean(f.editors[0].destroyed), confirm);
  }
});

test('closing after an expired save offers an exit without starting another wait', async () => {
  const pending = { pending: true, saving: false, version: 2, error: { code: 'SAVE_TIMEOUT', message: 'Editor sem resposta' } };
  const f = await page({ openEditor: true, confirmDiscard: () => true, respond: (path, { body }) => {
    if (path.endsWith('/config')) return { ...configured('old-key'), state: pending };
    assert.ok(path.endsWith('/discard'));
    assert.equal(body.version, 2);
    return { pending: false };
  } });
  f.editors[0].config.events.onDocumentReady();
  await f.leave();
  assert.equal(f.editors[0].destroyed, true);
});

test('an already scheduled autosave cannot interrupt the recovery destination picker', async () => {
  const pending = { pending: true, saving: false, version: 2, recoveryVersion: 2, recovery: true, error: { code: 'CONFLICT' } };
  let finish;
  const f = await page({ openEditor: true, respond: path => {
    if (path.endsWith('/config')) return { ...configured('old-key'), state: pending };
    if (path.endsWith('/recover')) return new Promise(resolve => { finish = resolve; });
    assert.ok(path.endsWith('/state'));
    return pending;
  } });
  f.editors[0].config.events.onDocumentReady();
  const recovery = f.recover();
  await new Promise(resolve => setImmediate(resolve));
  await f.fireTimers();
  assert.equal(f.requests.filter(path => path.endsWith('/save')).length, 0);
  finish({ path: '/tmp/recovery.docx', state: { ...pending, pending: false } });
  await recovery;
});
