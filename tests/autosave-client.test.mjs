import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';

async function page({ respond, openEditor = false } = {}) {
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
      createElement: () => ({}), head: { append: script => script.onload() } },
    location: { href: 'http://localhost:4351/?document=fixture' }, URL,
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
    fetch: async path => {
      requests.push(path);
      const result = respond ? await respond(path) : { pending: path.endsWith('/dirty'), saving: false };
      return { ok: !result.error, json: async () => ({ id: 'fixture', error: null, recovery: false, lastSavedAt: '2026-10-27T00:00:00Z', ...result }) };
    },
  });
  const api = openEditor ? await runInContext(`(async () => { ${source}\nreturn { leave, refresh }; })()`, context)
    : runInContext(prefix + '\nstate = { id: "fixture", pending: true, saving: false, error: null }; documentReady = true; ({ scheduleSave, saveOriginal });', context);
  const fireTimers = async () => {
    for (const [id, callback] of [...timers]) { timers.delete(id); await callback(); }
    await new Promise(resolve => setImmediate(resolve));
  };
  return { ...api, context, requests, fireTimers, editors, element };
}

test('an autosave timer does not issue another save after an explicit save confirmed the original', async () => {
  const f = await page();
  f.scheduleSave();
  await f.saveOriginal();
  await f.fireTimers();
  assert.equal(f.requests.filter(path => path.endsWith('/save')).length, 1);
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
  config: { document: { key } }, engineOrigin: 'http://localhost:8102',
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
