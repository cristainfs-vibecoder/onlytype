import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import en from '../locales/en-US.json' with { type: 'json' };
const html = await readFile(new URL('../extensions/style-editor/plugin/advanced.html', import.meta.url), 'utf8');
const source = html.match(/<body><script>([\s\S]*)<\/script><\/body>/)[1];
assert.doesNotMatch(html, /plugins\.js/);
const tick = () => new Promise(resolve => setImmediate(resolve));
const runShell = context => { runInNewContext(source, context); };

test('a cached entry resolves the current frontend release once on every opening and preserves plugin parameters', async () => {
  let revision = '1111111111111111';
  const requests = [], navigations = [];
  const context = { fetch: async (url, options) => { requests.push([url, options.cache]); return { ok: true, json: async () => ({ revision, url: `panel-${revision}.html` }) }; },
    location: { search: '?lang=pt&theme-type=dark&windowID=123', hash: '#panel', replace: url => navigations.push(url) }, document: { body: {} } };
  runShell(context); await tick();
  revision = '2222222222222222';
  runShell(context); await tick();
  assert.deepEqual(requests, [['panel/current.json', 'no-store'], ['panel/current.json', 'no-store']]);
  assert.deepEqual(navigations, ['panel-1111111111111111.html?lang=pt&theme-type=dark&windowID=123#panel', 'panel-2222222222222222.html?lang=pt&theme-type=dark&windowID=123#panel']);
});

test('an unavailable or invalid release reports failure instead of loading stale or external code', async () => {
  for (const response of [{ ok: false }, { ok: true, json: async () => ({ revision: '1111111111111111', url: 'https://example.org/evil.html' }) }]) {
    const body = {};
    const context = { fetch: async () => response, location: { replace: () => assert.fail('Must not navigate') }, document: { body } };
    runShell(context);
    await tick();
    assert.equal(body.textContent, en['errors.panelRelease']);
  }
});

test('native close identifies the panel frame separately from the child style dialog', async () => {
  const source = await readFile(new URL('../extensions/style-editor/ui/src/StylePanel.jsx', import.meta.url), 'utf8');
  const handler = source.slice(source.indexOf('    Asc.plugin.button = (id, windowId) =>'), source.indexOf('\n    load();', source.indexOf('    Asc.plugin.button = (id, windowId) =>')));
  const requests = [];
  let unmounts = 0, closes = 0;
  const editing = { current: { command: name => requests.push(name) } };
  const context = { window: { frameElement: { id: 'iframe_panel' } }, Asc: { plugin: { executeCommand: (command, payload) => { assert.equal(command, 'close'); assert.equal(payload, ''); closes++; } } }, root: { unmount: () => unmounts++ }, editing };
  runInNewContext(handler, context);
  // The style window confirms its drafts before it closes, whichever close was pressed.
  context.Asc.plugin.button(-1, 'child-dialog');
  context.Asc.plugin.button(-1, 'iframe_panel');
  assert.deepEqual(requests, ['styleDialogRequestClose', 'styleDialogRequestClose']); assert.equal(unmounts, 0);
  editing.current = null;
  context.Asc.plugin.button(-1, 'iframe_panel');
  assert.equal(unmounts, 1); assert.equal(closes, 1); assert.equal(requests.length, 2);
});
