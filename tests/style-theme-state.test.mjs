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
