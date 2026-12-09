import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { bundleRuntime } from '../extensions/grid/bundle.mjs';
import { createTranslator } from '../locales/runtime.js';
import { loadTranslations } from '../locales/bundle.mjs';
import { gzipSync } from 'node:zlib';

test('dialog accepts imported twip precision and Word intervals through 127', async () => {
  const source = await readFile(new URL('../extensions/grid/dialog.js', import.meta.url), 'utf8');
  const limits = source.slice(source.indexOf('  const decimal ='), source.indexOf('  const $ ='));
  const parser = source.slice(source.indexOf('  function parse(key)'), source.indexOf('  function describe(key'));
  const values = { horizontal: '12,05', vertical: '19,95', verticalEvery: '127', horizontalEvery: '101' };
  const parse = runInNewContext(limits + parser + '\nparse', { ...createTranslator(await loadTranslations(['grid.']), 'pt-BR'), field: key => ({ value: values[key] }) });
  for (const [key, expected] of Object.entries({ horizontal: 12.05, vertical: 19.95, verticalEvery: 127, horizontalEvery: 101 })) {
    assert.equal(parse(key).value, expected);
  }
  values.verticalEvery = '128';
  assert.ok(parse('verticalEvery').error);
  values.horizontal = '12,03';
  assert.match(parse('horizontal').error, /0,05/);
  values.horizontalEvery = '1,5';
  assert.ok(parse('horizontalEvery').error);
});

test('grid window inherits the editor theme and releases its event when closed', async () => {
  let dark = true;
  let paintCount = 0;
  const listeners = new Map();
  const window = {};
  const Common = {
    UI: { Themes: { isDarkTheme: () => dark } },
    NotificationCenter: {
      on: (name, callback) => listeners.set(name, callback),
      off: (name, callback) => { if (listeners.get(name) === callback) listeners.delete(name); },
    },
  };
  runInNewContext(await readFile(new URL('../extensions/grid/dialog.js', import.meta.url), 'utf8'), { window, Common });
  const element = { dataset: {} };
  const release = window.OnlyofficeLocalGridDialog.bindTheme(element, () => paintCount++);
  assert.equal(element.dataset.theme, 'dark');
  assert.equal(paintCount, 1);
  dark = false;
  listeners.get('uitheme:changed')();
  assert.equal(element.dataset.theme, 'light');
  assert.equal(paintCount, 2);
  release();
  assert.equal(listeners.size, 0);
});

test('the installed grid includes its local UI assets without external requests or a theme selector', async () => {
  const runtime = await bundleRuntime(fileURLToPath(new URL('../', import.meta.url)));
  const window = {};
  runInNewContext(runtime, { window });
  assert.equal(typeof window.OnlyofficeLocalGrid.install, 'function');
  assert.equal(typeof window.OnlyofficeLocalGridDialog.open, 'function');
  assert.ok(runtime.includes('data:font/woff2;base64,'));
  assert.ok(runtime.includes('<symbol'));
  assert.ok(runtime.includes('.grid-dialog, [data-theme='), 'base tokens and theme aliases must resolve on the same element');
  const markup = await readFile(new URL('../extensions/grid/dialog.html', import.meta.url), 'utf8');
  assert.equal(markup.includes('grid-theme'), false);
  assert.ok(gzipSync(runtime).length < 100000, 'the compressed runtime must stay under 100 KB');
});
