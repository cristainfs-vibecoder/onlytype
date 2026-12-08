import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/apiBuilder.js');
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

test('font context resolves style fonts and still accepts the native calculated family for a selected paragraph mark', { skip }, async () => {
  const source = await readFile(new URL('../validation/sources/sdkjs/word/apiBuilder.js', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('ApiTextPr.prototype.GetFontFeatureContext ='), source.indexOf('ApiTextPr.prototype.SetFontFeatures ='));
  const context = { ApiTextPr: function () {} }; vm.runInNewContext(body, context);
  const snapshot = (resolved, calculated) => context.ApiTextPr.prototype.GetFontFeatureContext.call({ GetFontFamily: () => resolved, TextPr: { FontFamily: { Name: calculated }, Bold: false, Italic: false } });
  assert.equal(snapshot('Equity OT A', 'Times New Roman').family, 'Equity OT A');
  assert.equal(snapshot(undefined, 'Equity OT A').family, 'Equity OT A');
  assert.equal(snapshot(undefined, undefined).family, undefined);
});
