import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

async function page({ dirty = false, pending = false, busy = false, failSave = false } = {}) {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, { classList: { toggle() {} }, hidden: true });
    return elements.get(id);
  };
  const window = { addEventListener() {} };
  let saves = 0;
  const source = await readFile(new URL('../public/app.mjs', import.meta.url), 'utf8');
  // Exercise the production module without initiating editor loading or template I/O.
  const prefix = source.slice(0, source.indexOf('\nif (!id) {'));
  const run = prefix + `\nstate = { pending: ${pending}, saving: false }; cacheDirty = false; unregisteredChanges = ${dirty}; templateBusy = ${busy};\n` +
    `saveOriginal = async () => { saves(); ${failSave ? "throw new Error('Conflito no original');" : 'state.pending = false; unregisteredChanges = false;'} };`;
  runInNewContext(run, {
    window, document: { getElementById: element, body: { classList: { toggle() {} } } },
    location: { href: 'http://127.0.0.1:4319/?document=fictitious' }, URL, setTimeout, clearTimeout,
    saves: () => saves++,
  });
  return { window, saves: () => saves };
}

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
