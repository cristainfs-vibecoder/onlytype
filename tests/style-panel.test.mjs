import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { atomicWrite } from '../server/files.mjs';
import { styleEditorPlugin } from '../server/style-editor.mjs';
import { panelStyles } from '../extensions/style-editor/ui/src/panel-model.js';

test('the panel can be restricted to a fictitious DOCX independently of the style menu', async context => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-panel-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'style-panel'));
  const state = { ready: true, enabled: false, documents: ['test'], version: '10.0.0-169', revision: 'abc' };
  await atomicWrite(join(root, 'style-panel/state.json'), JSON.stringify(state));
  const config = await styleEditorPlugin(root, { id: 'test', extension: 'docx' }, 'http://engine');
  assert.deepEqual(config.pluginsData, ['http://engine/sdkjs-plugins/local-style-editor/panel/config.json?v=abc']);
  assert.equal(config.autostart.length, 1);
  assert.equal(await styleEditorPlugin(root, { id: 'piece', extension: 'docx' }, 'http://engine'), undefined);
  await atomicWrite(join(root, 'style-panel/state.json'), JSON.stringify({ ...state, ready: false, enabled: true }));
  assert.equal(await styleEditorPlugin(root, { id: 'test', extension: 'docx' }, 'http://engine'), undefined);
});

test('previews resolve base fonts, explicit false, numbering and indentation without mutating styles', () => {
  const data = { defaults: { text: { sz: 24, rFonts: { ascii: 'Arial' } }, paragraph: {} }, styles: [
    { id: 'base', name: 'Base', text: { b: true, i: true, color: { r: 18, g: 52, b: 86 } }, paragraph: { ind: { left: 720 } } },
    { id: 'child', name: 'Título', base: 'base', text: { b: false, sz: 28, rFonts: { ascii: 'Minion 3' } }, paragraph: { ind: { firstLine: -360 } }, numbering: { level: 0, levels: [{ listFormat: 'decimal', listText: '%1.', listStart: 3 }] } },
  ] };
  const before = JSON.stringify(data);
  const child = panelStyles(data)[1];
  assert.equal(child.font.fontFamily, 'Minion 3');
  assert.equal(child.font.fontSize, 14);
  assert.equal(child.font.bold, false);
  assert.equal(child.font.italic, true);
  assert.equal(child.font.color, '#123456');
  assert.equal(child.paragraph.left, 36);
  assert.equal(child.paragraph.firstLine, -18);
  assert.equal(child.marker, '3.');
  assert.equal(JSON.stringify(data), before);
});

test('applying a paragraph style targets only the selected paragraphs without touching runs', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/panel-commands.js', import.meta.url), 'utf8');
  const style = { GetType: () => 'paragraph' };
  const applied = [];
  const selected = [1, 2].map(index => ({ SetStyle: next => { assert.equal(next, style); applied.push(index); return true; } }));
  const document = { GetStyle: () => style, GetRangeBySelect: () => ({ GetAllParagraphs: () => selected }) };
  const result = runInNewContext(`${source}\napplyPanelStyle()`, { Api: { GetDocument: () => document }, Asc: { scope: { panelStyleName: 'Título' } } });
  assert.equal(result.applied, true);
  assert.deepEqual(applied, [1, 2]);
});

test('list indentation takes precedence over zero document defaults and SDK font objects stay strings', () => {
  const result = panelStyles({ defaults: { text: { sz: 24 }, paragraph: { ind: { left: 0, firstLine: 0 } } }, styles: [{
    id: 'list', name: 'Lista', text: { rFonts: { ascii: { name: 'Minion 3', index: 42 } } }, paragraph: {},
    numbering: { level: 0, levels: [{ listText: '%1.', listFormat: 'decimal', listStart: 1, paragraph: { ind: { left: 720, firstLine: -360 } } }] },
  }] })[0];
  assert.equal(result.font.fontFamily, 'Minion 3');
  assert.equal(result.paragraph.left, 36);
  assert.equal(result.paragraph.firstLine, -18);
});

test('character styles require a selection and unknown styles never mutate the paragraph', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/panel-commands.js', import.meta.url), 'utf8');
  for (const style of [undefined, { GetType: () => 'character' }]) {
    const document = { GetStyle: () => style, GetRangeBySelect: () => null, GetCurrentParagraph: () => { throw Error('Must not touch current paragraph'); } };
    const result = runInNewContext(`${source}\napplyPanelStyle()`, { Api: { GetDocument: () => document }, Asc: { scope: { panelStyleName: 'Chosen' } } });
    assert.ok(result.error);
  }
});

test('panel and child dialog initialize against the panel manifest and reference readable local assets', async () => {
  const directory = new URL('../extensions/style-editor/plugin/panel/', import.meta.url);
  const config = JSON.parse(await readFile(new URL('config.json', directory)));
  assert.equal(config.variations[0].type, 'panelRight');
  const entry = config.variations[0].url;
  assert.match(entry, /^panel-[a-f0-9]{16}\.html$/);
  const html = await readFile(new URL(entry, directory), 'utf8');
  const dialog = /window\.styleDialogUrl="(dialog-[a-f0-9]{16}\.html)"/.exec(html)[1];
  for (const page of [html, await readFile(new URL(dialog, directory), 'utf8')]) {
    for (const asset of page.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (asset[1].endsWith('/v1/plugins.js')) continue;
      assert.ok((await readFile(new URL(asset[1], directory))).length > 0);
    }
  }
});
