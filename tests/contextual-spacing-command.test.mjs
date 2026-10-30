import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
function write(value, { supported = true, type = 'paragraph' } = {}) {
  const calls = [];
  const style = { GetType: () => type, ToJSON: () => '{"styleId":"heading","pPr":{"spacing":{"after":240}}}',
    GetTextPr() { throw Error('Unrelated text properties accessed'); },
    GetParaPr() { throw Error('Unrelated paragraph properties accessed'); }, SetName(name) { calls.push(['name', name]); return true; } };
  if (supported) style.SetNoSpacingAfter = next => { calls.push(['rule', next]); return true; };
  const result = runInNewContext(source + '\nwriteStyle()', { Api: { GetDocument: () => ({ GetStyle: () => style }) }, Asc: { scope: { styleName: 'Título 1', styleChanges: { noSpacingAfter: value } } } });
  return { calls, result };
}
test('spacing-only edits use the native action without replacing paragraph or text formatting', () => {
  for (const value of [true, false, null]) {
    const { result, calls } = write(value);
    assert.equal(result.saved, true, result.error);
    assert.deepEqual(calls, [['rule', value]]);
  }
});
test('unsupported engines, character styles and invalid spacing flags reject before writing', () => {
  for (const [value, options] of [[true, { supported: false }], [true, { type: 'run' }], ['true', {}]]) {
    const { result, calls } = write(value, options);
    assert.ok(result.error);
    assert.deepEqual(calls, []);
  }
});
