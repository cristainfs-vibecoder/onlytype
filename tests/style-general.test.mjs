import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
function rename(changes, { fail = false } = {}) {
  const calls = [];
  const definition = { styleId: 'stable', rPr: { kern: 24 }, pPr: { keepNext: true } };
  const style = { GetType: () => 'paragraph', GetName: () => 'Teste', ToJSON: () => JSON.stringify(definition), GetTextPr: () => ({ SetBold: value => calls.push(['bold', value]) }), GetParaPr: () => ({}), SetName: value => { calls.push(['name', value]); return !fail; }, SetTextPr: () => calls.push(['text']) };
  const other = { GetName: () => 'Outro', ToJSON: () => '{"styleId":"other"}' };
  const result = runInNewContext(`${source}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: () => style, GetAllStyles: () => [style, other] }) }, Asc: { scope: { styleName: 'Teste', styleDefinition: JSON.stringify(definition), styleChanges: changes } } });
  return { result, calls, definition };
}

test('renames the existing native style without rebuilding its definition', () => {
  const { result, calls, definition } = rename({ name: '  Novo nome  ', bold: true });
  assert.equal(result.saved, true);
  assert.equal(result.name, 'Novo nome');
  assert.deepEqual(calls, [['name', 'Novo nome'], ['bold', true], ['text']]);
  assert.deepEqual(definition, { styleId: 'stable', rPr: { kern: 24 }, pPr: { keepNext: true } });
});

test('rejects invalid names before any formatting or name writes', () => {
  for (const name of ['', '   ', 'OUTRO', 'Nome'.repeat(33)]) {
    const { result, calls } = rename({ bold: true, name });
    assert.ok(result.error, `Accepted invalid name: ${name}`);
    assert.deepEqual(calls, []);
  }
});

test('a refused native rename does not apply the pending formatting', () => {
  const { result, calls } = rename({ name: 'Novo nome', bold: true }, { fail: true });
  assert.ok(result.error);
  assert.deepEqual(calls, [['name', 'Novo nome']]);
});

test('an unrelated invalid property is rejected before the name is changed', () => {
  const { result, calls } = rename({ name: 'Novo nome', fontSize: -1 });
  assert.ok(result.error);
  assert.deepEqual(calls, []);
});
