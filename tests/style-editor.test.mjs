import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { atomicWrite } from '../server/files.mjs';
import { styleEditorPlugin } from '../server/style-editor.mjs';

test('the style editor is disabled by default and can be restricted to one fictitious DOCX', async context => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-style-config-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const session = { id: 'test-document', extension: 'docx' };
  assert.equal(await styleEditorPlugin(root, session, 'http://engine'), undefined);
  await mkdir(join(root, 'style-editor'));
  const path = join(root, 'style-editor/state.json');
  const state = { ready: true, enabled: false, version: '10.0.0-169', revision: 'test', documents: ['test-document'] };
  await atomicWrite(path, JSON.stringify(state));
  assert.deepEqual(await styleEditorPlugin(root, session, 'http://engine'), { pluginsData: ['http://engine/sdkjs-plugins/local-style-editor/config.json?v=test'], options: { 'asc.{719DD606-10FA-46D6-B135-547E263415B9}': { gallery: true } } });
  assert.deepEqual(await styleEditorPlugin(root, { ...session, extension: 'dotx' }, 'http://engine'), { pluginsData: ['http://engine/sdkjs-plugins/local-style-editor/config.json?v=test'], options: { 'asc.{719DD606-10FA-46D6-B135-547E263415B9}': { gallery: true } } });
  assert.equal(await styleEditorPlugin(root, { ...session, id: 'real-document' }, 'http://engine'), undefined);
  assert.equal(await styleEditorPlugin(root, { ...session, extension: 'xlsx' }, 'http://engine'), undefined);
  await atomicWrite(path, JSON.stringify({ ...state, ready: false, enabled: true }));
  assert.equal(await styleEditorPlugin(root, session, 'http://engine'), undefined);
  await atomicWrite(path, JSON.stringify({ ...state, version: 'other-version', enabled: true }));
  assert.equal(await styleEditorPlugin(root, session, 'http://engine'), undefined);
});

test('style validation rejects invalid changes before touching properties or the selection', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const style = { GetType: () => 'paragraph', GetTextPr: () => { throw new Error('Validation mutated text properties'); }, GetParaPr: () => { throw new Error('Validation mutated paragraph properties'); } };
  for (const changes of [{ fontSize: -2 }, { before: -1 }, { alignment: 'invalid' }, { fontFamily: '' }, { unknown: 1 }, { bold: 'true' }, { lineValue: 240, lineRule: 'invalid' }]) {
    const result = runInNewContext(`${source}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: name => { assert.equal(name, 'Chosen style'); return style; } }) }, Asc: { scope: { styleName: 'Chosen style', styleChanges: changes } } });
    assert.match(result.error, /inválid/);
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
