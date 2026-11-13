import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

test('a Finder error survives healthy polling until a successful retry', async () => {
  const source = await readFile(new URL('../public/app.mjs', import.meta.url), 'utf8');
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, { hidden: true, textContent: '', dataset: {}, value: '' });
    return elements.get(id);
  };
  const state = { id: 'original', pending: false, saving: false, error: null, recovery: false };
  let polling;
  let failing = true;
  const document = {
    getElementById: element,
    createElement: () => ({}),
    head: { append: script => script.onload() },
    body: { classList: { toggle() {} } }
  };
  await runInNewContext(`(async () => { ${source}\n})()`, {
    document, URL, location: { href: 'http://localhost/?document=original' },
    window: { addEventListener() {} }, AbortSignal,
    DocsAPI: { DocEditor: class {} },
    setInterval: callback => { polling = callback; }, setTimeout, clearTimeout,
    fetch: async path => {
      if (path.endsWith('/reveal')) return { ok: !failing, json: async () => failing ? { message: 'O documento foi movido ou removido.' } : { revealed: true } };
      return { ok: true, json: async () => path.endsWith('/config') ? { state, config: {}, engineOrigin: 'http://localhost' } : state };
    }
  });
  await element('reveal').onclick();
  assert.equal(element('message').hidden, false);
  assert.equal(element('message').textContent, 'O documento foi movido ou removido.');
  polling();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(element('message').hidden, false);
  assert.equal(element('message').textContent, 'O documento foi movido ou removido.');
  failing = false;
  await element('reveal').onclick();
  assert.equal(element('message').hidden, true);
  assert.equal(element('reveal').disabled, false);
  state.error = { message: 'O original foi preservado por conflito.' };
  state.recovery = true;
  polling();
  await new Promise(resolve => setImmediate(resolve));
  await element('reveal').onclick();
  assert.equal(element('message').hidden, false);
  assert.match(element('message').textContent, /O original foi preservado por conflito/);
  assert.equal(element('recover').hidden, false);
});
