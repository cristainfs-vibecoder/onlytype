import test from 'node:test';
import assert from 'node:assert/strict';
const { editorThemeType } = await import('../extensions/style-editor/ui/src/theme-state.js').catch(error => {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  return {};
});
test('custom style windows use the plugin theme even without a theme query parameter', () => {
  assert.equal(typeof editorThemeType, 'function');
  assert.equal(editorThemeType({ type: 'light' }, null), 'light');
  assert.equal(editorThemeType({ type: 'dark' }, 'light'), 'dark');
});
test('theme state accepts the installed native Type field and standalone URL fallback', () => {
  assert.equal(typeof editorThemeType, 'function');
  assert.equal(editorThemeType({ Type: 'light' }, 'dark'), 'light');
  assert.equal(editorThemeType(undefined, 'light'), 'light');
  assert.equal(editorThemeType(undefined, null), 'dark');
});

test('the panel forwards each live theme only to its open style window', async () => {
  const { readFile } = await import('node:fs/promises');
  const { runInNewContext } = await import('node:vm');
  const source = await readFile(new URL('../extensions/style-editor/ui/src/StylePanel.jsx', import.meta.url), 'utf8');
  const callback = source.match(/const theme = next => \{[^\n]+\};/)[0];
  const calls = [], document = { documentElement: { dataset: {} } }, editing = { current: null };
  const theme = runInNewContext(callback + '\ntheme', { document, editing });
  theme({ type: 'dark' }); assert.equal(calls.length, 0);
  editing.current = { command: (...args) => calls.push(args) };
  for (const next of [{ type: 'light', colors: { background: 'white' } }, { type: 'dark' }]) {
    theme(next); assert.equal(document.documentElement.dataset.theme, next.type);
    assert.deepEqual(calls.at(-1), ['styleDialogTheme', next]);
  }
});
