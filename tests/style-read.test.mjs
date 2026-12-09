import { translateError } from './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from './style-i18n-fixture.mjs';

test('catalog reads use the same native Office API without starting a builder command', async () => {
  const { readStyleData } = await import('../extensions/style-editor/ui/src/read-style-data.js');
  const api = { GetDocument: () => ({}) };
  const host = { AscBuilder: { Word: { Api: api } }, Asc: { plugin: { callCommand: () => { throw Error('Read started an edit action'); } } } };
  assert.deepEqual(readStyleData(host, (native, scope) => { assert.equal(native, api); return JSON.stringify(scope); }, { styleName: 'Heading 1' }), { styleName: 'Heading 1' });
  assert.throws(() => readStyleData(host, () => ({ error: 'Teste' })), /Teste/);
});

test('the published catalog reader accepts an explicit read-only API context', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/panel-commands.js', import.meta.url), 'utf8');
  const api = { GetDocument: () => ({ GetAllStyles: () => [], GetDefaultTextPr: () => ({ ToJSON: () => '{}' }), GetDefaultParaPr: () => ({ ToJSON: () => '{}' }), GetCurrentParagraph: () => null }) };
  const value = runInNewContext(`${source}\nreadPanelStyles(nativeApi)`, { nativeApi: api });
  assert.equal(JSON.parse(value).styles.length, 0);
});

test('style preflight validates without applying setters and catches stale snapshots before a builder action', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const style = { GetType: () => 'paragraph', ToJSON: () => '{"styleId":"same"}', GetTextPr: () => { throw Error('Preflight must not mutate'); } };
  const api = { GetDocument: () => ({ GetStyle: () => style }) };
  const scope = { styleName: 'Heading 1', styleDefinition: '{"styleId":"same"}', styleChanges: { bold: true } };
  const result = runInNewContext(`${source}\nwriteStyle(nativeApi, commandScope)`, { nativeApi: api, commandScope: scope });
  assert.equal(result.validated, true);
  scope.styleDefinition = '{}';
  const stale = runInNewContext(`${source}\nwriteStyle(nativeApi, commandScope)`, { nativeApi: api, commandScope: scope });
  assert.match(translateError(stale), /mudou/);
});
