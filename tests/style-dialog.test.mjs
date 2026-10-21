import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { previewCounter } from '../extensions/style-editor/ui/src/preview-counter.js';

test('native style edits accept proven font properties without replacing the definition', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const applied = [];
  const text = { SetCaps: value => applied.push(['caps', value]), SetSpacing: value => applied.push(['tracking', value]) };
  const style = { GetType: () => 'paragraph', ToJSON: () => '{"styleId":"stable"}', GetTextPr: () => text, GetParaPr: () => ({}), SetTextPr: value => assert.equal(value, text) };
  const result = runInNewContext(`${source}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: () => style }) }, Asc: { scope: { styleName: 'Amostra', styleChanges: { caps: true, tracking: 20 } } } });
  assert.equal(result.saved, true);
  assert.deepEqual(applied, [['caps', true], ['tracking', 20]]);
});

test('a linked style is protected before accessing or mutating its properties', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const style = { GetType: () => 'paragraph', ToJSON: () => '{"link":"paired"}', GetTextPr: () => { throw Error('Touched linked style'); } };
  const result = runInNewContext(`${source}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: () => style }) }, Asc: { scope: { styleName: 'Vinculado', styleChanges: { bold: true } } } });
  assert.match(result.error, /vinculado/i);
});

test('the lightweight list preview formats roman and alphabetic markers', () => {
  assert.equal(previewCounter(3, 'lowerRoman'), 'iii');
  assert.equal(previewCounter(49, 'upperRoman'), 'XLIX');
  assert.equal(previewCounter(27, 'lowerLetter'), 'aa');
});

test('an outdated style snapshot is refused before editing', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const style = { GetType: () => 'paragraph', ToJSON: () => '{"styleId":"same","changed":true}', GetTextPr: () => { throw Error('Mutated stale definition'); } };
  const result = runInNewContext(`${source}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: () => style }) }, Asc: { scope: { styleName: 'Teste', styleDefinition: '{"styleId":"same"}', styleChanges: { bold: true } } } });
  assert.match(result.error, /mudou/);
});

test('special tab leaders cannot be replaced by the simpler native tab setter', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const style = { GetType: () => 'paragraph', ToJSON: () => '{"pPr":{"tabs":[{"pos":1440,"val":"right","leader":"dot"}]}}', GetTextPr: () => { throw Error('Mutated special tabs'); } };
  const result = runInNewContext(`${source}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: () => style }) }, Asc: { scope: { styleName: 'Teste', styleChanges: { tabs: [{ pos: 720, val: 'left' }] } } } });
  assert.match(result.error, /especiais/);
});
