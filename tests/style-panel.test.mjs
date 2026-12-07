import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { atomicWrite } from '../server/files.mjs';
import { styleEditorPlugin } from '../server/style-editor.mjs';
import { panelStyles } from '../extensions/style-editor/ui/src/panel-model.js';
import { defaultOrganization, reconcileOrganization, createGroup } from '../extensions/style-editor/ui/src/panel-organization.js';
import { WINDOW_SIZE, WINDOW_MIN_WIDTH, readWindowState } from '../extensions/style-editor/ui/src/native-window-state.js';
import { createOrganizationStore } from '../extensions/style-editor/ui/src/panel-organization-storage.js';

test('the panel can be restricted to a fictitious DOCX independently of the style menu', async context => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-panel-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'style-panel'));
  const state = { ready: true, enabled: false, documents: ['test'], version: '10.0.0-169', revision: 'abc' };
  await atomicWrite(join(root, 'style-panel/state.json'), JSON.stringify(state));
  const config = await styleEditorPlugin(root, { id: 'test', extension: 'docx' }, 'http://engine');
  assert.deepEqual(config.pluginsData, ['http://engine/sdkjs-plugins/local-style-editor/config.json?v=abc']);
  assert.deepEqual(config.autostart, ['asc.{719DD606-10FA-46D6-B135-547E263415B9}']);
  assert.equal(config.options[config.autostart[0]].gallery, false);
  assert.equal(config.options[config.autostart[0]].nativeFontPicker, undefined);
  await mkdir(join(root, 'style-editor'));
  await atomicWrite(join(root, 'style-editor/state.json'), JSON.stringify({ ...state, revision: 'xyz' }));
  const combined = await styleEditorPlugin(root, { id: 'test', extension: 'docx' }, 'http://engine');
  assert.deepEqual(combined.pluginsData, ['http://engine/sdkjs-plugins/local-style-editor/config.json?v=xyz-abc']);
  assert.deepEqual(combined.autostart, config.autostart);
  assert.equal(combined.options[config.autostart[0]].gallery, true);
  assert.equal(combined.options[config.autostart[0]].nativeFontPicker, undefined);
  await atomicWrite(join(root, 'style-panel/state.json'), JSON.stringify({ ...state, nativeFontPicker: true }));
  const verified = await styleEditorPlugin(root, { id: 'test', extension: 'docx' }, 'http://engine');
  assert.equal(verified.options[config.autostart[0]].nativeFontPicker, true);
  await rm(join(root, 'style-editor'), { recursive: true });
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

test('applying a paragraph style resets the selected paragraphs through native style and text formatting actions', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/panel-commands.js', import.meta.url), 'utf8');
  const style = { ToJSON: () => '{}', GetType: () => 'paragraph' };
  const applied = [];
  const selected = [1, 2].map(index => ({
    SetStyle() { throw Error('The Builder setter preserves pasted direct formatting'); },
    Paragraph: {
      SetParagraphStyle(name) { applied.push([index, 'style', name]); },
      Clear_TextFormatting(highlight) { applied.push([index, 'clear', highlight]); },
    },
  }));
  const document = { GetStyle: () => style, GetRangeBySelect: () => ({ GetAllParagraphs: () => selected }) };
  const result = runInNewContext(`${source}\napplyPanelStyle()`, { Api: { GetDocument: () => document }, Asc: { scope: { panelStyleName: 'Título' } } });
  assert.equal(result.applied, true);
  assert.deepEqual(applied, [[1, 'style', 'Título'], [1, 'clear', true], [2, 'style', 'Título'], [2, 'clear', true]]);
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
  for (const style of [undefined, { ToJSON: () => '{}', GetType: () => 'character' }]) {
    const document = { GetStyle: () => style, GetRangeBySelect: () => null, GetCurrentParagraph: () => { throw Error('Must not touch current paragraph'); } };
    const result = runInNewContext(`${source}\napplyPanelStyle()`, { Api: { GetDocument: () => document }, Asc: { scope: { panelStyleName: 'Chosen' } } });
    assert.ok(result.error);
  }
});

test('a collapsed native range is not a text selection for applying character styles', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/panel-commands.js', import.meta.url), 'utf8');
  const document = { GetStyle: () => ({ ToJSON: () => '{}', GetType: () => 'run' }), GetRangeBySelect: () => ({ GetText: () => '', SetStyle: () => { throw Error('Must not change paragraph style'); } }) };
  const result = runInNewContext(`${source}\napplyPanelStyle()`, { Api: { GetDocument: () => document }, Asc: { scope: { panelStyleName: 'Caractere' } } });
  assert.match(result.error, /Selecione um trecho/);
});

test('native run styles are applied as text properties without calling the paragraph-style range setter', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/panel-commands.js', import.meta.url), 'utf8');
  const style = { ToJSON: () => '{}', GetType: () => 'run' }; let applied;
  const properties = { SetStyle: value => assert.equal(value, style) };
  const range = { GetText: () => 'selecionado', SetStyle: () => { throw Error('Must not change paragraph style'); }, SetTextPr: value => { applied = value; return true; } };
  const document = { GetStyle: () => style, GetRangeBySelect: () => range };
  const result = runInNewContext(`${source}\napplyPanelStyle()`, { Api: { GetDocument: () => document, CreateTextPr: () => properties }, Asc: { scope: { panelStyleName: 'Caractere' } } });
  assert.equal(result.applied, true);
  assert.equal(applied, properties);
});

test('panel and child dialog initialize against the panel manifest and reference readable local assets', async () => {
  const root = new URL('../extensions/style-editor/plugin/', import.meta.url);
  const directory = new URL('panel/', root);
  const config = JSON.parse(await readFile(new URL('config.json', root)));
  assert.equal(config.name, 'ONLYOFFICE Advanced');
  assert.equal(config.variations.length, 1);
  assert.equal(config.variations[0].type, 'panelRight');
  assert.equal(config.variations[0].url, 'advanced.html');
  assert.ok((await readFile(new URL('advanced.html', root), 'utf8')).includes("cache: 'no-store'"));
  await assert.rejects(readFile(new URL('config.json', directory)), { code: 'ENOENT' });
  const entry = JSON.parse(await readFile(new URL('current.json', directory))).url;
  assert.match(entry, /^panel-[a-f0-9]{16}\.html$/);
  const html = await readFile(new URL(entry, root), 'utf8');
  const dialog = /window\.styleDialogUrl="(dialog-[a-f0-9]{16}\.html)"/.exec(html)[1];
  for (const page of [new URL(entry, root), new URL(dialog, root)]) {
    const contents = await readFile(page, 'utf8');
    for (const asset of contents.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (asset[1].endsWith('/v1/plugins.js')) continue;
      assert.ok((await readFile(new URL(asset[1], page))).length > 0);
    }
  }
});

test('style dialog reopens at the saved preview width with both native sizes clamped', async () => {
  const source = await readFile(new URL('../extensions/style-editor/ui/src/StylePanel.jsx', import.meta.url), 'utf8');
  const edit = source.slice(source.indexOf('  function edit('), source.indexOf('\n  useEffect(() => {', source.indexOf('  function edit(')));
  for (const [saved, view, size] of [
    [{ wide: false }, [1600, 1000], [912, 784]],
    [{ wide: true }, [1600, 1000], [1312, 784]],
    [{ left: 10, top: 20, collapsed: true }, [1600, 1000], [1312, 784]],
    [null, [1000, 700], [1000, 700]],
    [{ wide: false }, [800, 600], [800, 600]],
    ['blocked', [1600, 1000], [1312, 784]],
  ]) {
    let shown, resized;
    const parent = { innerWidth: view[0], innerHeight: view[1], get localStorage() { if (saved === 'blocked') throw Error('Security'); return { getItem: () => JSON.stringify(saved) }; } };
    runInNewContext(edit + '\nedit({ name: "Base" });', {
      WINDOW_SIZE, WINDOW_MIN_WIDTH, readWindowState, canEditStyles: () => true,
      editing: { current: null }, closeModal: { current: null }, URL, location: { href: 'https://example.test/' },
      window: { parent, styleDialogUrl: 'dialog.html' },
      Asc: { PluginWindow: function () { this.id = 'dialog'; this.attachEvent = () => {}; this.show = value => { shown = value; }; },
        plugin: { info: {}, executeMethod: (method, args) => { assert.equal(method, 'ResizeWindow'); resized = args; } } },
    });
    assert.deepEqual(Array.from(shown.size), size);
    assert.deepEqual(JSON.parse(JSON.stringify(resized)), ['dialog', size, [Math.min(912, size[0]), size[1]], [1312, size[1]]]);
  }
});

test('style dialog enables native horizontal resizing from 912 to 1312 with height locked at 784', async () => {
  const source = await readFile(new URL('../extensions/style-editor/ui/src/StylePanel.jsx', import.meta.url), 'utf8');
  assert.match(source, /import \{ WINDOW_SIZE, WINDOW_MIN_WIDTH, readWindowState \} from '.\/native-window-state\.js';/);
  assert.match(source, /modal\.show\(\{[^\n]+size: \[width, height\][^\n]+\}\);/);
  assert.match(source, /executeMethod\('ResizeWindow', \[modal\.id, \[width, height\], \[Math\.min\(WINDOW_MIN_WIDTH, width\), height\], \[WINDOW_SIZE\[0\], height\]\]\);/);
});

test('editorial layout keeps the form width and hides the preview at 1191px', async () => {
  const css = await readFile(new URL('../extensions/style-editor/ui/src/editor-layout.css', import.meta.url), 'utf8');
  assert.match(css, /--sd-form-width:704px;/);
  assert.match(css, /\.sd-dialog\.sd-editorial \.sd-workspace \{[^}]*grid-template-columns:var\(--sd-form-width\) minmax\(0,1fr\);/);
  assert.match(css, /@media\(max-width:1191px\) \{\s*\.sd-dialog\.sd-editorial \.sd-workspace \{ grid-template-columns:minmax\(0,1fr\); \}\s*\.sd-dialog\.sd-editorial \.sd-preview-column \{ display:none; \}/);
  const compact = css.match(/@media\(max-width:911px\) \{([\s\S]*?)\n\}/)?.[1];
  assert.ok(compact);
  assert.doesNotMatch(compact, /--sd-preview-column|\.sd-preview-column/);
});

async function panelRuntime() {
  const source = await readFile(new URL('../extensions/style-editor/ui/src/StylePanel.jsx', import.meta.url), 'utf8');
  const commands = await readFile(new URL('../extensions/style-editor/plugin/panel-commands.js', import.meta.url), 'utf8');
  const request = source.slice(source.indexOf('let queue ='), source.indexOf('function StylePanel()'));
  const effectStart = source.indexOf('  useEffect(() => {\n    let mounted = true;') + '  useEffect(() => {'.length;
  const effect = source.slice(effectStart, source.indexOf('\n  }, []);', effectStart));
  const callbacks = new Map();
  const pluginEvents = new Map();
  const lifecycle = new Map();
  const pending = [];
  let calls = 0;
  let current = '';
  let paragraphStyle = 'Normal';
  let defaults = {text:{},paragraph:{}};
  let visibility;
  let organization = defaultOrganization();
  let organizationRaw = null;
  let organizationReads = 0;
  const organizationStore = createOrganizationStore({read:()=>{organizationReads++;return organizationRaw;},write:raw=>{organizationRaw=raw;},onChange:next=>{organization=next;}});
  const messages = [];
  const nativeStyle = name => { paragraphStyle = name; for (const callback of callbacks.get('asc_onParaStyleName') || []) callback(name); };
  const style = name => ({ GetName: () => name, GetType: () => 'paragraph', GetTextPr: () => ({ GetFontFamily: () => 'Arial' }),
    GetParaPr: () => ({ GetNumPr: () => null }), ToJSON: () => JSON.stringify({ styleId: name, rPr: {}, pPr: {} }) });
  const styles = ['Normal', 'Heading 1', 'Heading 2'].map(style);
  const editor = { asc_registerCallback: (event, callback) => { if (!callbacks.has(event)) callbacks.set(event, new Set()); callbacks.get(event).add(callback); },
    asc_unregisterCallback: (event, callback) => { callbacks.get(event)?.delete(callback); if (!callbacks.get(event)?.size) callbacks.delete(event); } };
  const plugin = { theme: { type: 'dark' }, attachEditorEvent: (event, callback) => pluginEvents.set(event, callback),
    detachEditorEvent: (event, callback) => { if (pluginEvents.get(event) === callback) pluginEvents.delete(event); },
    callCommand: () => { throw Error('Catalog reads must not create native builder actions'); } };
  const context = { Asc: { scope: {}, plugin }, Api: { GetDocument: () => ({ GetAllStyles: () => styles,
    GetDefaultTextPr: () => ({ ToJSON: () => JSON.stringify(defaults.text) }), GetDefaultParaPr: () => ({ ToJSON: () => JSON.stringify(defaults.paragraph) }),
    GetCurrentParagraph: () => ({ GetStyle: () => style(paragraphStyle) }) }) },
    parent: { Asc: { editor } }, document: { documentElement: { dataset: {} } },
    readStyleData: (host, command) => { if(command===context.readPanelDefaults)return command(context.Api);calls += 1; return new Promise(resolve => pending.push({ command: () => command(context.Api), callback: value => resolve(typeof value === 'string' ? JSON.parse(value) : value) })); },
    editing: { current: null }, panel: { current: {} }, closeModal: { current: null }, refresh: { current: null },
    setCurrent: value => { current = typeof value === 'function' ? value(current) : value; },
    lastCatalog: { current: [] },
    updateOrganization: transform => { organization = transform(organization); }, reconcileOrganization,
    organizationStore: { current: organizationStore },
    setStyles() {}, setMessage: value => { if (value) messages.push(value); }, panelStyles, setTimeout, clearTimeout,
    addEventListener: (event, callback) => lifecycle.set(event, callback),
    removeEventListener: (event, callback) => { if (lifecycle.get(event) === callback) lifecycle.delete(event); },
    IntersectionObserver: class { constructor(callback) { visibility = callback; } observe() {} disconnect() {} } };
  context.window = context;
  const cleanup = runInNewContext(`${commands}\n${request}\n(() => {${effect}\n})()`, context);
  const tick = () => new Promise(resolve => setImmediate(resolve));
  async function respond(beforeReturn) {
    await tick();
    const next = pending.shift();
    if (!next) return false;
    const result = next.command();
    beforeReturn?.();
    // Native builder completion updates the cursor even for a read-only command.
    pluginEvents.get('onTargetPositionChanged')?.();
    next.callback(result);
    await tick();
    return true;
  }
  await tick();
  return { nativeStyle, respond, get calls() { return calls; }, get current() { return current; },
    get organization() { return organization; }, get organizationReads() { return organizationReads; },
    get catalog() { return context.lastCatalog.current; },setDefaults: value=>{defaults=value;},
    setOrganizationRaw: raw => { organizationRaw = raw; },
    nativeCatalog: () => { for (const callback of callbacks.get('asc_onInitEditorStyles') || []) callback(); },
    get listeners() { return [...callbacks.values()].reduce((total, set) => total + set.size, 0); },
    undo: () => { for (const callback of callbacks.get('asc_onUndoRedo') || []) callback(); },
    pagehide: () => lifecycle.get('pagehide')?.({ persisted: true }),
    pageshow: () => lifecycle.get('pageshow')?.({ persisted: true }),
    geometry: () => pluginEvents.get('onTargetPositionChanged')?.(),
    visibility: visible => visibility([{ isIntersecting: visible }]),
    async close() { cleanup(); while (await respond()) {} assert.equal(callbacks.size, 0); assert.equal(pluginEvents.size, 0); assert.equal(lifecycle.size, 0); assert.deepEqual(messages, [], 'Catalog refresh must complete without swallowed exceptions'); } };
}

test('the parent editor callback is released on pagehide and restored once after a persisted return', async () => {
  const panel = await panelRuntime();
  try {
    await panel.respond();
    for (let i = 0; i < 3; i += 1) {
      panel.pagehide();
      assert.equal(panel.listeners, 0);
      panel.pageshow();
      await panel.respond();
      assert.equal(panel.listeners, 4);
    }
  } finally { await panel.close(); }
});

test('the panel keeps its style catalog when the current selection has no readable paragraph', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/panel-commands.js', import.meta.url), 'utf8');
  const document = { GetAllStyles: () => [], GetDefaultTextPr: () => ({ ToJSON: () => '{}' }),
    GetDefaultParaPr: () => ({ ToJSON: () => '{}' }), GetCurrentParagraph: () => { throw Error('Shape selection'); } };
  const result = runInNewContext(`${source}\nreadPanelStyles()`, { Api: { GetDocument: () => document } });
  assert.equal(typeof result, 'string');
  assert.deepEqual(JSON.parse(result), { styles: [], defaults: { text: {}, paragraph: {} }, current: '' });
});

test('native style notifications update the panel without a cursor-query feedback loop or a stale snapshot', async () => {
  const panel = await panelRuntime();
  try {
    assert.equal(panel.calls, 1);
    await panel.respond(() => panel.nativeStyle('Heading 2'));
    for (let i = 0; i < 5; i += 1) await panel.respond();
    assert.equal(panel.calls, 1, 'Reading styles must not start a repeating current-paragraph query');
    assert.equal(panel.current, 'Heading 2', 'A newer native selection must win over the catalog snapshot');
    for (let i = 0; i < 100; i += 1) panel.geometry();
    panel.nativeStyle('Heading 1');
    panel.nativeStyle('Normal');
    assert.equal(panel.current, 'Normal');
    assert.equal(panel.calls, 1);
    panel.visibility(false);
    panel.nativeStyle('Heading 2');
    panel.visibility(true);
    await panel.respond();
    assert.equal(panel.calls, 2);
    assert.equal(panel.current, 'Heading 2');
    panel.undo();
    await panel.respond();
    assert.equal(panel.calls, 2, 'a text Undo must not serialize the unchanged style catalog');
    panel.nativeCatalog();
    await panel.respond();
    assert.equal(panel.calls, 3, 'native catalog notifications still refresh restored styles');
  } finally { await panel.close(); }
});

test('Undo restores native style organization without reloading every style preview',async()=>{
 const panel=await panelRuntime();
 try {
  await panel.respond();const calls=panel.calls,reads=panel.organizationReads;
  const changed=createGroup(defaultOrganization(),'Grupo de teste');
  panel.setOrganizationRaw(JSON.stringify(changed));panel.undo();await panel.respond();
  assert.ok(panel.organization.groups.some(g=>g.name==='Grupo de teste'));
  assert.ok(panel.organizationReads>reads);
  assert.equal(panel.calls,calls,'metadata history must use its own small native property read');
  panel.setOrganizationRaw(null);panel.undo();await panel.respond();
  assert.deepEqual(panel.organization,defaultOrganization());assert.equal(panel.calls,calls);
 } finally {await panel.close();}
});

test('Undo of document defaults refreshes inherited previews even without a native catalog notification',async()=>{
 const panel=await panelRuntime();
 try {
  await panel.respond();const calls=panel.calls;
  panel.setDefaults({text:{sz:28},paragraph:{}});panel.undo();await panel.respond();
  assert.equal(panel.calls,calls+1);assert.equal(panel.catalog.find(s=>s.name==='Normal').font.fontSize,14);
  panel.setDefaults({text:{sz:28},paragraph:{ind:{left:720}}});panel.undo();await panel.respond();
  assert.equal(panel.calls,calls+2);assert.equal(panel.catalog.find(s=>s.name==='Normal').paragraph.left,36);
  panel.undo();await panel.respond();assert.equal(panel.calls,calls+2,'unchanged defaults still avoid a full catalog read');
 } finally {await panel.close();}
});


test('applying a style with a collapsed selection resets the whole current paragraph', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/panel-commands.js', import.meta.url), 'utf8');
  const style = { ToJSON: () => '{}', GetType: () => 'paragraph' };
  const calls = [];
  const paragraph = { Paragraph: { SetParagraphStyle(name) { calls.push(name); }, Clear_TextFormatting(highlight) { calls.push(highlight); } } };
  const document = { GetStyle: () => style, GetRangeBySelect: () => null, GetCurrentParagraph: () => paragraph };
  const result = runInNewContext(`${source}\napplyPanelStyle()`, { Api: { GetDocument: () => document }, Asc: { scope: { panelStyleName: 'Título' } } });
  assert.equal(result.applied, true);
  assert.deepEqual(calls, ['Título', true]);
});

test('missing native reset support is rejected for every selected paragraph before any mutation', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/panel-commands.js', import.meta.url), 'utf8');
  const style = { ToJSON: () => '{}', GetType: () => 'paragraph' };
  for (const missing of ['SetParagraphStyle', 'Clear_TextFormatting']) {
    let writes = 0;
    const valid = () => ({ Paragraph: { SetParagraphStyle() { writes++; }, Clear_TextFormatting() { writes++; } } });
    const selected = [valid(), valid()];
    delete selected[1].Paragraph[missing];
    const document = { GetStyle: () => style, GetRangeBySelect: () => ({ GetAllParagraphs: () => selected }) };
    const result = runInNewContext(`${source}\napplyPanelStyle()`, { Api: { GetDocument: () => document }, Asc: { scope: { panelStyleName: 'Título' } } });
    assert.ok(result.error, missing);
    assert.equal(result.applied, undefined, missing);
    assert.equal(writes, 0, missing);
  }
});

test('paragraph preflight validates native reset support without changing formatting', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/panel-commands.js', import.meta.url), 'utf8');
  let writes = 0;
  const paragraph = { Paragraph: { SetParagraphStyle() { writes++; }, Clear_TextFormatting() { writes++; } } };
  const api = { GetDocument: () => ({ GetStyle: () => ({ ToJSON: () => '{}', GetType: () => 'paragraph' }), GetRangeBySelect: () => null, GetCurrentParagraph: () => paragraph }) };
  const result = runInNewContext(`${source}\napplyPanelStyle(nativeApi, scope)`, { nativeApi: api, scope: { panelStyleName: 'Título' } });
  assert.equal(result.validated, true);
  assert.equal(writes, 0);
});

test('table styles require the active table and preflight never applies to paragraphs', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/panel-commands.js', import.meta.url), 'utf8');
  let writes = 0;
  const style = { GetType: () => 'table', ToJSON: () => '{}' };
  let table = null;
  const document = { GetStyle: () => style, GetRangeBySelect: () => null, GetActiveTable: () => table };
  const api = { GetDocument: () => document }, scope = { panelStyleName: 'Tabela' };
  const run = preflight => runInNewContext(`${source}\napplyPanelStyle(${preflight ? 'nativeApi, scope' : ''})`, { nativeApi: api, scope, Api: api, Asc: { scope } });
  assert.match(run().error, /tabela/);
  table = { SetStyle: value => { assert.equal(value, style); writes++; return true; } };
  assert.equal(run(true).validated, true);
  assert.equal(writes, 0);
  assert.equal(run().applied, true);
  assert.equal(writes, 1);
});

test('numbering styles apply their native level and reject missing links or invalid levels before mutation', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/panel-commands.js', import.meta.url), 'utf8');
  const writes = [];
  const nativeLevel = { index: 2 };
  let binding = null;
  const style = { GetType: () => 'numbering', ToJSON: () => '{"pPr":{"numPr":{"ilvl":2}}}', GetParaPr: () => ({ GetNumPr: () => binding }) };
  const paragraph = { SetNumbering: value => { writes.push(value); return true; }, SetStyle: () => { throw Error('Numbering is not a paragraph style'); } };
  const api = { GetDocument: () => ({ GetStyle: () => style, GetRangeBySelect: () => null, GetCurrentParagraph: () => paragraph }) };
  const scope = { panelStyleName: 'Lista' };
  const run = preflight => runInNewContext(`${source}\napplyPanelStyle(${preflight ? 'nativeApi, scope' : ''})`, { nativeApi: api, scope, Api: api, Asc: { scope } });
  assert.match(run().error, /lista/);
  binding = { GetNumbering: () => ({ GetLevel: index => { assert.equal(index, 2); return nativeLevel; } }) };
  assert.equal(run(true).validated, true);
  assert.deepEqual(writes, []);
  scope.panelStyleLevel = 9;
  assert.match(run().error, /inválido/);
  delete scope.panelStyleLevel;
  assert.equal(run().applied, true);
  assert.deepEqual(writes, [nativeLevel]);
});

test('panel keeps document colors with at least 3:1 contrast against the light card', () => {
  const defaults = { text: { color: { r: 0, g: 0, b: 0, auto: true } }, paragraph: {} };
  const [automatic, explicit, white, light, heading] = panelStyles({ defaults, styles: [
    { id: 'auto', type: 'paragraph', name: 'Normal', text: {}, paragraph: {} },
    { id: 'rgb', type: 'paragraph', name: 'Cor própria', text: { color: { r: 0, g: 0, b: 0, auto: false } }, paragraph: {} },
    { id: 'white', type: 'paragraph', name: 'Branco', text: { color: { r: 255, g: 255, b: 255 } }, paragraph: {} },
    { id: 'light', type: 'paragraph', name: 'Claro', text: { color: { r: 240, g: 240, b: 240 } }, paragraph: {} },
    { id: 'heading', type: 'paragraph', name: 'Título 1', text: { color: { r: 33, g: 90, b: 112 } }, paragraph: {} },
  ] });
  assert.equal(automatic.font.color, null);
  assert.equal(automatic.surface, undefined);
  assert.equal(explicit.font.color, '#000000');
  assert.equal(explicit.surface, undefined);
  assert.equal(white.font.color, null);
  assert.equal(light.font.color, null);
  assert.equal(heading.font.color, '#215a70');
});


test('option C gives only explicit colors with 3:1 contrast a light surface in the dark theme', () => {
  const defaults = { text: { color: { r: 0, g: 0, b: 0, auto: true } }, paragraph: {} };
  const colors = [null, { r: 31, g: 78, b: 121 }, { r: 240, g: 240, b: 240 }, { r: 128, g: 128, b: 128 }];
  const styles = panelStyles({ defaults, styles: colors.map((color, index) => ({ id: String(index), type: 'paragraph', text: color ? { color } : {}, paragraph: {} })) });
  assert.deepEqual(styles.map(style => style.previewSurface), ['dark', 'light', 'dark', 'dark']);
  assert.equal(styles[1].font.color, '#1f4e79');
  assert.equal(styles[2].font.color, null);
  assert.equal(styles[3].font.color, '#808080', 'light theme keeps its existing threshold against #f5f5f5');
});
