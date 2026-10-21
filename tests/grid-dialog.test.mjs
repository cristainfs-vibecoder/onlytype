import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { bundleRuntime } from '../extensions/grid/bundle.mjs';
import { gzipSync } from 'node:zlib';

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
