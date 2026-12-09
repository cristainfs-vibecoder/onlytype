import { translateError } from './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from './style-i18n-fixture.mjs';

test('style validation rejects invalid changes before touching properties or the selection', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const style = { GetType: () => 'paragraph', GetTextPr: () => { throw new Error('Validation mutated text properties'); }, GetParaPr: () => { throw new Error('Validation mutated paragraph properties'); } };
  for (const changes of [{ fontSize: -2 }, { before: -1 }, { alignment: 'invalid' }, { fontFamily: '' }, { unknown: 1 }, { bold: 'true' }, { lineValue: 240, lineRule: 'invalid' }]) {
    const result = runInNewContext(`${source}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: name => { assert.equal(name, 'Chosen style'); return style; } }) }, Asc: { scope: { styleName: 'Chosen style', styleChanges: changes } } });
    assert.match(translateError(result), /inválid/);
  }
});

test('serialized style commands update only requested properties of the named style', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const changes = [];
  const text = { SetFontSize: value => changes.push(['fontSize', value]) };
  const paragraph = { SetJc: value => changes.push(['alignment', value]), SetSpacingAfter: value => changes.push(['after', value]) };
  const style = { GetType: () => 'paragraph', GetTextPr: () => text, GetParaPr: () => paragraph,
    SetTextPr: value => assert.equal(value, text), SetParaPr: value => assert.equal(value, paragraph) };
  const result = runInNewContext(`${source}\nwriteStyle()`, {
    Api: { GetDocument: () => ({ GetStyle: name => { assert.equal(name, 'Target'); return style; } }) },
    Asc: { scope: { styleName: 'Target', styleChanges: { fontSize: 40, alignment: 'center', after: 240 } } }
  });
  assert.equal(result.saved, true);
  assert.deepEqual(changes, [['fontSize', 40], ['alignment', 'center'], ['after', 240]]);
});
