import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';

async function page({ respond } = {}) {
  const source = await readFile(new URL('../public/app.mjs', import.meta.url), 'utf8');
  const prefix = source.slice(0, source.indexOf('\nif (!id) {'));
  const elements = new Map(), timers = new Map(), requests = [];
  let sequence = 0;
  let clock = 0;
  const element = id => {
    if (!elements.has(id)) elements.set(id, { hidden: true, dataset: {}, classList: { toggle() {} } });
    return elements.get(id);
  };
  const context = createContext({
    document: { getElementById: element, body: { classList: { toggle() {} } } },
    location: { href: 'http://127.0.0.1:4319/?document=fixture' }, URL,
    window: { addEventListener() {} },
    Date: class extends Date { static now() { return clock; } },
    setTimeout: (callback, milliseconds) => {
      if (milliseconds < 2000) { queueMicrotask(() => { clock += milliseconds; callback(); }); return ++sequence; }
      const id = ++sequence; timers.set(id, callback); return id;
    },
    clearTimeout: id => timers.delete(id),
    fetch: async path => {
      requests.push(path);
      const result = respond ? await respond(path) : { pending: path.endsWith('/dirty'), saving: false };
      return { ok: true, json: async () => ({ id: 'fixture', error: null, recovery: false, lastSavedAt: '2026-10-27T00:00:00Z', ...result }) };
    },
  });
  const api = runInContext(prefix + '\nstate = { id: "fixture", pending: true, saving: false, error: null }; documentReady = true; ({ scheduleSave, saveOriginal });', context);
  const fireTimers = async () => {
    for (const [id, callback] of [...timers]) { timers.delete(id); await callback(); }
    await new Promise(resolve => setImmediate(resolve));
  };
  return { ...api, context, requests, fireTimers };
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
