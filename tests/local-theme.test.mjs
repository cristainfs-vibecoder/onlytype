import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../public/theme.js', import.meta.url), 'utf8');

test('local files start dark and reopen with a deliberate light preference', () => {
  const storage = new Map();
  function open() {
    const dataset = {}, button = { setAttribute() {} };
    runInNewContext(source, {
      localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
      document: { documentElement: { dataset }, getElementById: () => button, addEventListener: (_, ready) => ready() },
    });
    return { dataset, button };
  }
  const fresh = open();
  assert.equal(fresh.dataset.theme, 'dark');
  assert.equal(fresh.button.title, 'Usar tema claro');
  fresh.button.onclick();
  assert.equal(open().dataset.theme, 'light');
});
