import { translateError } from './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from './style-i18n-fixture.mjs';

test('the style dialog reads own and inherited features from native APIs without flattening the style', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const properties = raw => new Proxy({}, { get: (target, method) => method === 'ToJSON' ? () => JSON.stringify(raw) : method === 'GetFontFeatures' ? () => raw.fontFeatures : method.startsWith('Set') ? () => { throw Error('Read mutated a property'); } : () => undefined });
  const parent = { GetName: () => 'Base', GetType: () => 'paragraph', ToJSON: () => '{"styleId":"base"}', GetTextPr: () => properties({}), GetParaPr: () => properties({}), GetEffectiveTextPr: () => properties({ fontFeatures: 'frac=1;zero=1' }) };
  const child = { GetName: () => 'Filho', GetType: () => 'paragraph', ToJSON: () => '{"styleId":"child","basedOn":"base"}', GetTextPr: () => properties({ fontFeatures: 'ss02=1;zero=0' }), GetParaPr: () => properties({}), GetEffectiveTextPr: () => properties({ fontFeatures: 'frac=1;ss02=1;zero=0' }) };
  const document = { GetStyle: name => name === 'Filho' ? child : parent, GetAllStyles: () => [parent, child], GetDefaultTextPr: () => properties({}), GetDefaultParaPr: () => properties({}) };
  const result = JSON.parse(runInNewContext(`${source}\nreadStyle(nativeApi, scope)`, { nativeApi: { GetDocument: () => document }, scope: { styleName: 'Filho' } }));
  assert.equal(result.fontFeaturesSupported, true);
  assert.equal(result.ownFontFeatures, 'ss02=1;zero=0');
  assert.equal(result.inheritedFontFeatures, 'frac=1;zero=1');
  assert.equal(result.values.fontFeatures, 'frac=1;ss02=1;zero=0');
});

test('font controls keep inherited tags out of the style draft and can inherit a single tag again', async () => {
  const { changeFeature, effectiveFeatures } = await import('../extensions/style-editor/ui/src/font-features.js');
  const own = changeFeature('ss02=1;zero=1', 'ss02', 'inherit');
  assert.equal(own, 'zero=1');
  assert.equal(effectiveFeatures('frac=1;ss02=0', own), 'frac=1;ss02=0;zero=1');
  assert.equal(changeFeature(null, 'lnum', '1'), 'lnum=1;onum=0');
  assert.equal(effectiveFeatures('frac=1', null), 'frac=1');
  assert.equal(effectiveFeatures('frac=1', ''), '');
});

test('style writes replace only font feature overrides, including per-tag removal and clearing all', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  for (const settings of ['zero=1', null, '']) {
    const calls = [];
    const text = { SetFontFeatures: value => calls.push(value) };
    const style = { GetType: () => 'paragraph', ToJSON: () => '{}', GetTextPr: () => text, GetParaPr: () => ({}), SetTextPr: value => assert.equal(value, text) };
    const scope = { styleName: 'Fonte teste', styleChanges: { fontFeatures: settings } };
    const result = runInNewContext(`${source}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: () => style }) }, Asc: { scope } });
    assert.equal(result.saved, true, result.error);
    assert.deepEqual(calls, settings === null ? [null] : [null, settings]);
  }
});

test('invalid font feature settings and unsupported engines are rejected before any write', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  for (const settings of ['ss02=yes', 'x=1', 'ss02=-1', 'ss02=65536', { ss02: 1 }]) {
    const style = { GetType: () => 'paragraph', ToJSON: () => '{}', GetTextPr: () => { throw Error('Validation started a write'); } };
    const result = runInNewContext(`${source}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: () => style }) }, Asc: { scope: { styleName: 'Teste', styleChanges: { fontFeatures: settings } } } });
    assert.match(translateError(result), /inválid/);
  }
  const style = { GetType: () => 'paragraph', ToJSON: () => '{}', GetTextPr: () => ({}) };
  const result = runInNewContext(`${source}\nwriteStyle(nativeApi, scope)`, { nativeApi: { GetDocument: () => ({ GetStyle: () => style }) }, scope: { styleName: 'Teste', styleChanges: { fontFeatures: 'ss02=1' } } });
  assert.match(translateError(result), /indisponível/);
});
