import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, mkdir, writeFile, symlink, rm, realpath, stat } from 'node:fs/promises';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import vm from 'node:vm';
import * as web from '../desktop/web-layer.mjs';

const pt=JSON.parse(await readFile(new URL('../locales/pt-BR.json',import.meta.url)));
const run = promisify(execFile);

test('templates-page patch rejects missing and ambiguous anchors and bypasses the online component', () => {
  const anchor = 'function rg(){';
  assert.throws(() => web.patchStartPage('<head></head>'), /anchor/);
  assert.throws(() => web.patchStartPage('<head></head>' + anchor + anchor), /anchor/);
  assert.throws(() => web.patchStartPage('</head></head>' + anchor), /anchor/);
  const result = web.patchStartPage('<head></head>' + anchor + 'throw Error("online page executed");}');
  assert.match(result, /my-templates.js/);
  let cleanup;
  const page = {};
  const context = vm.createContext({ window: { onlyofficeMyTemplates: { page: fn => { cleanup = fn; return page; } } }, H: () => {}, UC: () => 'pt-BR' });
  vm.runInContext(result.slice(result.indexOf(anchor)), context);
  assert.equal(context.rg(), page);
  assert.equal(cleanup, context.H);
});

test('native one-level catalog, path boundaries, previews and queued resolver lifetime', { skip: process.platform !== 'darwin' }, async t => {
  const { buildTemplateReader } = await import('../desktop/templates-native/build.mjs');
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-templates-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const output = join(root, 'build');
  await mkdir(output);
  const { executable } = await buildTemplateReader(output, { test: true });
  await buildTemplateReader(output); // Ad-hoc sign and verify the production dylib too.
  const models = join(await realpath(root), 'models');
  for (const name of ['2. Contratos/sub', '10. Outros', '6. Backup', '7. Affinity', '.private', '~$temp']) await mkdir(join(models, name), { recursive: true });
  const files = ['Base.DOTX', 'A10.dotx', 'A2.dotx', '~$Base.dotx', 'macro.dotm', 'document.docx', '.hidden.dotx', '6. Backup/hidden.dotx', '7. Affinity/hidden.dotx', '.private/hidden.dotx', '2. Contratos/São "João".dotx', '2. Contratos/sub/Nested.dotx'];
  for (const name of files) await writeFile(join(models, name), 'unchanged template');
  const outside = join(await realpath(root), 'models-other');
  await mkdir(outside);
  await writeFile(join(outside, 'escape.dotx'), 'outside');
  await symlink(outside, join(models, 'escape'));
  await symlink(join(models, '2. Contratos'), join(models, 'alias'));
  await symlink(join(models, 'Base.DOTX'), join(models, 'link.dotx'));
  const config = join(output, 'templates.json');
  await writeFile(config, JSON.stringify({ root: models, exclude: ['6. Backup', '7. Affinity'], token: 'test-secret' }));
  const settings = join(root, 'preferences', 'advanced-templates.json');
  const call = async (method, argument, token = 'test-secret') => JSON.parse((await run(executable, [config, JSON.stringify([token, argument]), method, settings], { timeout: 20000 })).stdout);
  await t.test('catalog lists only one level, naturally sorts and filters files and directories', async () => {
    const value = await call('catalog', '');
    assert.deepEqual(value, { name: 'models', directory: '', folders: [{ name: '2. Contratos', directory: '2. Contratos' }, { name: '10. Outros', directory: '10. Outros' }], templates: [
      { name: 'A2', path: join(models, 'A2.dotx') }, { name: 'A10', path: join(models, 'A10.dotx') }, { name: 'Base', path: join(models, 'Base.DOTX') },
    ] });
    const child = await call('catalog', '2. Contratos');
    assert.deepEqual(child, { name: 'models', directory: '2. Contratos', folders: [{ name: 'sub', directory: '2. Contratos/sub' }], templates: [{ name: 'São "João"', path: join(models, '2. Contratos/São "João".dotx') }] });
    assert.equal(await readFile(child.templates[0].path, 'utf8'), 'unchanged template');
  });
  await t.test('catalog rejects traversal, absolute paths, NUL, filtered paths and symlink escapes', async () => {
    assert.equal((await call('catalog', '', 'wrong')).error, 'FORBIDDEN');
    for (const directory of ['..', '2. Contratos/../', models, 'a\0b', 'escape', 'alias', '6. Backup', '7. Affinity', '.private', '~$temp']) assert.equal((await call('catalog', directory)).error, 'FORBIDDEN', directory);
    assert.equal((await call('catalog', 'missing')).error, 'READ_FAILED');
    assert.deepEqual((await call('catalog', '10. Outros')).templates, []);
  });
  await t.test('exclusions come from config; missing or invalid lists add no exclusions', async () => {
    const configured = await readFile(config);
    try {
      await writeFile(config, JSON.stringify({ root: models, token: 'test-secret', exclude: ['10. Outros'] }));
      assert.equal((await call('catalog', '10. Outros')).error, 'FORBIDDEN');
      assert.equal((await call('catalog', '6. Backup')).templates.length, 1);
      for (const exclude of [undefined, null, '6. Backup', ['6. Backup', 1], [''], ['a/b'], ['a\0b']]) {
        await writeFile(config, JSON.stringify({ root: models, token: 'test-secret', exclude }));
        const value = await call('catalog', '');
        assert.deepEqual(value.folders.map(folder => folder.name), ['2. Contratos', '6. Backup', '7. Affinity', '10. Outros']);
        assert.equal((await call('catalog', '6. Backup')).templates.length, 1);
        assert.equal((await call('catalog', '.private')).error, 'FORBIDDEN');
      }
    } finally { await writeFile(config, configured); }
  });
  await t.test('settings override the shipped root; missing and invalid overrides fall back', async () => {
    await mkdir(join(root, 'preferences'));
    try {
      await writeFile(settings, JSON.stringify({ root: outside }));
      const value = await call('catalog', '');
      assert.equal(value.name, 'models-other');
      assert.deepEqual(value.templates, [{ name: 'escape', path: join(outside, 'escape.dotx') }]);
      assert.equal((await call('catalog', '', 'wrong')).error, 'FORBIDDEN');
      for (const root of ['relative', '~/models', join(outside, 'missing'), join(outside, 'escape.dotx'), 1, null]) {
        await writeFile(settings, JSON.stringify({ root }));
        assert.equal((await call('catalog', '')).name, 'models');
      }
      for (const json of ['{', '[]', 'null', '{}']) {
        await writeFile(settings, json);
        assert.equal((await call('catalog', '')).name, 'models');
      }
    } finally { await rm(settings, { force: true }); }
    assert.equal((await call('catalog', '')).name, 'models');
  });
  await t.test('exclusions are case-insensitive for catalog, preview and edit', async () => {
    const configured = await readFile(config);
    try {
      await writeFile(config, JSON.stringify({ root: models, token: 'test-secret', exclude: ['6. BACKUP', '7. affinity'] }));
      assert.equal((await call('catalog', '')).folders.length, 2);
      for (const method of ['catalog', 'preview', 'edit']) {
        const path = method === 'catalog' ? '6. Backup' : join(models, '6. Backup/hidden.dotx');
        assert.equal((await call(method, path)).error, 'FORBIDDEN');
      }
    } finally { await writeFile(config, configured); }
  });
  await t.test('edit validates token and rejects outside, non-dotx, excluded and symlink paths', async () => {
    assert.deepEqual(await call('edit', join(models, 'Base.DOTX')), { path: join(models, 'Base.DOTX') });
    assert.equal((await call('edit', join(models, 'Base.DOTX'), 'wrong')).error, 'FORBIDDEN');
    for (const path of [join(outside, 'escape.dotx'), join(models, 'document.docx'), join(models, 'link.dotx'), join(models, 'alias/São "João".dotx'), join(models, 'escape/escape.dotx'), join(models, '6. Backup/hidden.dotx'), join(models, 'missing.dotx'), join(models, 'a\0.dotx'), 'relative.dotx']) {
      assert.equal((await call('edit', path)).error, 'FORBIDDEN', path);
    }
    await mkdir(join(models, 'directory.dotx'));
    try { assert.equal((await call('edit', join(models, 'directory.dotx'))).error, 'FORBIDDEN'); }
    finally { await rm(join(models, 'directory.dotx'), { recursive: true }); }
  });
  await t.test('preview rejects outside, symlink, non-template, directory and invalid paths', async () => {
    for (const path of [join(outside, 'escape.dotx'), join(models, 'escape/escape.dotx'), join(models, 'link.dotx'), join(models, 'document.docx'), join(models, '6. Backup/hidden.dotx'), join(models, '7. Affinity/hidden.dotx'), join(models, '2. Contratos'), '/tmp/outside.dotx', 'relative.dotx', join(models, 'a\0.dotx'), join(models, '../models-other/escape.dotx')]) assert.equal((await call('preview', path)).error, 'FORBIDDEN', path);
    assert.equal((await call('preview', join(models, 'Base.DOTX'), 'wrong')).error, 'FORBIDDEN');
  });
  await t.test('browser revalidates edit messages against the current root before calling the app delegate', async () => {
    const path = join(models, 'Base.DOTX');
    assert.deepEqual(await call('browser-edit', path), { opened: [path], main: true });
    for (const path of [join(outside, 'escape.dotx'), join(models, 'document.docx'), join(models, 'link.dotx'), join(models, '6. Backup/hidden.dotx')]) {
      assert.deepEqual((await call('browser-edit', path)).opened, []);
    }
    await writeFile(settings, JSON.stringify({ root: outside }));
    try {
      assert.deepEqual((await call('browser-edit', path)).opened, []);
      const other = join(outside, 'escape.dotx');
      assert.deepEqual((await call('browser-edit', other)).opened, [other]);
    } finally { await rm(settings, { force: true }); }
  });
  await t.test('renderer registers async methods, sends validated edits and settles pending folder choices once', async () => {
    assert.deepEqual(await call('lifecycle', join(models, 'Base.DOTX')), { roles: 3, methods: 4, edit: true, invalid: true, token: true, duplicate: true, chosen: true, cancelled: true, stopped: true });
  });
  await t.test('settings path uses the enclosing app bundle identifier and settings writes create a private directory', async () => {
    const contents = join(root, 'Fixture.app', 'Contents');
    await mkdir(contents, { recursive: true });
    await writeFile(join(contents, 'Info.plist'), '<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>test.templates.fixture</string></dict></plist>');
    assert.deepEqual(await call('settings-path', join(contents, 'Resources/editors/desktop-sdk-plugins/advanced-templates/advanced-templates.dylib')), { path: join(homedir(), 'Library/Application Support/test.templates.fixture/advanced-templates.json') });
    await rm(join(root, 'preferences'), { recursive: true });
    assert.deepEqual(await call('save', outside), { ok: true });
    try {
      assert.deepEqual(JSON.parse(await readFile(settings, 'utf8')), { root: outside });
      assert.equal((await stat(join(root, 'preferences'))).mode & 0o777, 0o700);
      assert.equal((await call('catalog', '')).name, 'models-other');
      assert.deepEqual(await call('save', join(outside, 'missing')), { ok: false });
      assert.deepEqual(JSON.parse(await readFile(settings, 'utf8')), { root: outside });
    } finally { await rm(settings, { force: true }); }
  });
  await t.test('preview returns a JPEG for a synthetic DOTX when QuickLook access is available', async t => {
    const path = join(models, 'Tiny.dotx');
    const source = join(root, 'tiny-source');
    await mkdir(join(source, '_rels'), { recursive: true });
    await mkdir(join(source, 'word'));
    await writeFile(join(source, '[Content_Types].xml'), '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml"/></Types>');
    await writeFile(join(source, '_rels/.rels'), '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    await writeFile(join(source, 'word/document.xml'), '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Local template preview</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>');
    await run('/usr/bin/zip', ['-q', '-r', path, '[Content_Types].xml', '_rels', 'word'], { cwd: source });
    const before = await readFile(path);
    const { stdout, stderr } = await run(executable, [config, JSON.stringify(['test-secret', path]), 'preview', settings], { timeout: 20000, maxBuffer: 4000000 });
    assert.deepEqual(await readFile(path), before);
    const value = JSON.parse(stdout);
    if (value.error === 'PREVIEW_FAILED' && /sandbox_extension_issue_file.*failed/.test(stderr)) {
      t.skip('macOS sandbox denies the QuickLook file extension');
      return;
    }
    assert.match(value.url || '', /^data:image\/jpeg;base64,/);
    assert.deepEqual([...Buffer.from(value.url.split(',')[1], 'base64').subarray(0, 3)], [255, 216, 255]);
  });
  await t.test('C++ catch-all catches Objective-C and C++ exceptions with ARC on arm64', async () => {
    const { stdout } = await run(executable, [config, '[]', 'exceptions', settings]);
    assert.deepEqual(JSON.parse(stdout), { caught: 2 });
  });
  await t.test('concurrent native calls drain on Stop and settle and release every resolver once', async () => {
    const { stdout } = await run(executable, [config, JSON.stringify(['test-secret', '']), 'queue', settings], { timeout: 20000 });
    assert.deepEqual(JSON.parse(stdout), { resolved: 8, rejected: 1, released: 9 });
  });
});

class Element {
  children = []; attributes = {}; listeners = {}; textContent = ''; disabled = false; classList = new Set();
  constructor(tag) { this.tagName = tag; }
  append(...nodes) { for (const node of nodes) node.parent=this; this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(key, value) { this.attributes[key] = value; }
  addEventListener(event, fn) { this.listeners[event] = fn; }
  removeEventListener(event, fn) { if (this.listeners[event] === fn) delete this.listeners[event]; }
  click() { if (!this.disabled) this.listeners.click?.(); }
  remove() { if(this.parent)this.parent.children=this.parent.children.filter(node=>node!==this); }
}
const find = (node, predicate) => [node, ...node.children.flatMap(child => typeof child === 'object' ? find(child, () => true) : [])].filter(predicate);
const flush = async (rounds = 20) => { for (let i = 0; i < rounds; i++) await Promise.resolve(); };
class VisibleObserver {
  constructor(callback) { this.callback=callback; }
  observe(target) { this.callback([{target,isIntersecting:true}]); }
  disconnect() {}
}
async function uiContext(editor = {}, Observer = VisibleObserver, CacheMap = Map, language = 'pt-BR') {
  const context = vm.createContext({ window: { onlyofficeTemplatesConfig: { token: 'test-secret' }, AscDesktopEditor: editor }, document: { createElement: tag => new Element(tag) }, IntersectionObserver: Observer, Map: CacheMap, AbortController, setTimeout, clearTimeout });
  vm.runInContext(await web.bundleTemplates({ token: 'test-secret' }), context);
  const ui = context.window.onlyofficeMyTemplates, page = ui.page;
  ui.page = cleanup => page(cleanup, language);
  return ui;
}

test('template click requests native unsaved creation, never ordinary file opening', async () => {
  const commands = [];
  const ui = await uiContext({ execCommand: (...args) => commands.push(args) });
  ui.openTemplate('/models/A & "B".dotx');
  assert.deepEqual(commands.map(([command, payload]) => [command, JSON.parse(payload)]), [['create:new', { template: { path: '/models/A & "B".dotx', id: -1 } }]]);
  for (const path of ['/models/macro.dotm', 'https://example.com/x.dotx', '/models/a\0.dotx']) assert.throws(() => ui.openTemplate(path), /template/i);
  assert.equal(commands.length, 1);
});

test('pencil uses advancedTemplateEdit and reports rejected edits in the page status', async () => {
  const calls = [];
  const ui = await uiContext({
    execCommand: () => assert.fail('pencil must use the native edit method'),
    advancedTemplateEdit: async (...args) => { calls.push(args); throw Error('Host failure'); },
    advancedTemplateCatalog: async () => '{"name":"models","directory":"","folders":[],"templates":[{"name":"A","path":"/models/A.dotx"}]}',
    advancedTemplatePreview: async () => '{"error":"PREVIEW_FAILED"}',
  });
  let cleanup;
  const page = ui.page(fn => { cleanup = fn; });
  await flush();
  find(page, el => el.title === pt['templates.edit'].replace('{0}', 'A'))[0].click(); await flush();
  assert.deepEqual(calls, [['test-secret', '/models/A.dotx']]);
  assert.equal(find(page, el => el.attributes.role === 'status')[0].textContent, 'Host failure');
  await assert.rejects(ui.editTemplate('/models/macro.dotm'), /template/i);
  cleanup();
});

test('folder choice clears previews and refetches root; cancellation leaves the page alone', async () => {
  const calls = [], catalogs = [], previews = [];
  let result = { cancelled: true }, resolve;
  const ui = await uiContext({
    advancedTemplateChooseFolder: (...args) => { calls.push(args); return new Promise(done => { resolve = done; }); },
    advancedTemplateCatalog: async (_, directory) => {
      catalogs.push(directory);
      return JSON.stringify({ name: 'models', directory, folders: directory ? [] : [{ name: 'Sub', directory: 'Sub' }], templates: [{ name: 'A', path: '/models/A.dotx' }] });
    },
    advancedTemplatePreview: async (_, path) => { previews.push(path); return '{"url":"data:image/jpeg;base64,AA=="}'; },
  });
  let cleanup;
  const page = ui.page(fn => { cleanup = fn; }); await flush();
  const choose = find(page, el => el.title === pt['templates.chooseFolder'])[0];
  assert.ok(choose);
  find(page, el => el.title === 'Sub')[0].click(); await flush();
  assert.deepEqual(catalogs, ['', 'Sub']);
  assert.equal(previews.length, 1);
  choose.click(); choose.click(); await flush();
  assert.equal(choose.disabled, true);
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [['test-secret', { prompt: pt['templates.choosePrompt'], message: pt['templates.chooseMessage'] }]]);
  resolve(JSON.stringify(result)); await flush();
  assert.equal(choose.disabled, false);
  assert.deepEqual(catalogs, ['', 'Sub']);
  result = { root: '/models' };
  choose.click(); resolve(JSON.stringify(result)); await flush();
  assert.deepEqual(catalogs, ['', 'Sub', '']);
  assert.equal(previews.length, 2);
  cleanup();
  choose.click(); await flush();
  assert.equal(calls.length, 2);
});

test('catalog UI sends the selected directory and refuses late results after cancellation', async () => {
  let resolve;
  const calls = [];
  const ui = await uiContext({ advancedTemplateCatalog: (...args) => { calls.push(args); return new Promise(done => { resolve = done; }); } });
  const controller = new AbortController();
  const pending = ui.readCatalog(controller.signal, '2. Contratos');
  controller.abort();
  resolve('{"directory":"2. Contratos","folders":[],"templates":[]}');
  await assert.rejects(pending, /templates\.cancelled/);
  assert.deepEqual(calls, [['test-secret', '2. Contratos']]);
  await assert.rejects(ui.readCatalog(controller.signal, ''), /templates\.cancelled/);
  assert.equal(calls.length, 1);
});

test('catalog UI decodes JSON text and surfaces native read errors', async () => {
  const ui = await uiContext({ advancedTemplateCatalog: async (_, directory) => directory === 'bad' ? '{"error":"READ_FAILED"}' : '{"directory":"","folders":[],"templates":[{"name":"A","path":"/models/A.dotx"}]}' });
  assert.equal((await ui.readCatalog(new AbortController().signal, '')).templates[0].name, 'A');
  await assert.rejects(ui.readCatalog(new AbortController().signal, 'bad'), /READ_FAILED/);
});

test('page navigates folders and breadcrumbs, caches sequential previews, refreshes and cleans up', async () => {
  const catalogs = [], previews = [], pending = [];
  const ui = await uiContext({
    advancedTemplateCatalog: async (token, directory) => { catalogs.push([token, directory]); return JSON.stringify(directory ? { name: 'My templates', directory, folders: [], templates: [{ name: 'A', path: '/models/A.dotx' }, { name: 'B', path: '/models/B.dotx' }] } : { name: 'My templates', directory: '', folders: [{ name: '2. Contratos', directory: '2. Contratos' }], templates: [] }); },
    advancedTemplatePreview: (token, path) => { previews.push([token, path]); return new Promise(resolve => pending.push(resolve)); },
  });
  let cleanup;
  const page = ui.page(fn => { cleanup = fn; });
  await flush();
  assert.equal(page.className, 'templates-page my-templates');
  const button = text => find(page, el => el.tagName === 'button' && (el.textContent === text || el.title === text))[0];
  const breadcrumbs = find(page, el => el.tagName === 'nav')[0];
  assert.equal(breadcrumbs.hidden, true);
  assert.equal(breadcrumbs.children.length, 0);
  button('2. Contratos').click(); await flush();
  assert.equal(breadcrumbs.hidden, false);
  assert.deepEqual(catalogs, [['test-secret', ''], ['test-secret', '2. Contratos']]);
  assert.deepEqual(previews, [['test-secret', '/models/A.dotx']]);
  pending.shift()('{"url":"data:image/jpeg;base64,AA=="}'); await flush();
  assert.equal(previews.length, 2);
  pending.shift()('{"error":"PREVIEW_FAILED"}'); await flush();
  assert.equal(find(page, el => el.tagName === 'img').length, 1);
  assert.equal(button('2. Contratos').attributes['aria-current'], 'page');
  button('My templates').click(); await flush(); button('2. Contratos').click(); await flush();
  assert.deepEqual(previews.slice(2), [['test-secret', '/models/B.dotx']]); // A cached, failed B retried
  button(pt['templates.refresh']).click(); await flush();
  assert.equal(previews.length, 4);
  cleanup(); for (const resolve of pending.splice(0)) resolve('{"url":"data:image/jpeg;base64,AA=="}'); await flush();
  assert.equal(previews.length, 4);
  assert.equal(find(page, el => el.tagName === 'img').length, 0);
  const reads = catalogs.length;
  button(pt['templates.refresh']).click(); await flush();
  assert.equal(catalogs.length, reads);
});

test('page ignores stale folder listings and reports empty folders and errors', async () => {
  const pending = [];
  const ui = await uiContext({ advancedTemplateCatalog: (_, directory) => new Promise(resolve => pending.push({ directory, resolve })) });
  let cleanup;
  const page = ui.page(fn => { cleanup = fn; });
  const refresh = find(page, el => el.tagName === 'button' && el.title === pt['templates.refresh'])[0];
  refresh.click();
  assert.equal(pending.length, 2);
  pending[1].resolve('{"directory":"","folders":[],"templates":[]}'); await flush();
  const status = find(page, el => el.attributes.role === 'status')[0];
  assert.equal(status.textContent, pt['templates.empty']);
  pending[0].resolve('{"error":"READ_FAILED"}'); await flush();
  assert.equal(status.textContent, pt['templates.empty']);
  refresh.click(); pending[2].resolve('{"error":"READ_FAILED"}'); await flush();
  assert.equal(status.textContent, pt['templates.readFailed']);
  cleanup();
});

function controlledObserver() {
  const observers=[];
  class Observer {
    constructor(callback,options){this.callback=callback;this.options=options;this.targets=[];observers.push(this);}
    observe(target){this.targets.push(target);}
    disconnect(){this.disconnected=true;}
    emit(targets,visible=true){this.callback(targets.map(target=>({target,isIntersecting:visible})));}
  }
  return {Observer,observers};
}

test('250 template cards request previews only near the viewport and disconnect on navigation/cleanup',async()=>{
  const {Observer,observers}=controlledObserver(),calls=[],templates=Array.from({length:250},(_,i)=>({name:String(i),path:`/models/${i}.dotx`}));
  let release,cleanup;
  const ui=await uiContext({advancedTemplateCatalog:async()=>JSON.stringify({name:'models',directory:'',folders:[],templates}),
    advancedTemplatePreview:(_,path)=>{calls.push(path);return new Promise(resolve=>release=resolve);}},Observer);
  const page=ui.page(fn=>cleanup=fn); await flush();
  assert.equal(calls.length,0);
  const observer=observers[0];assert.equal(observer.targets.length,250);assert.equal(observer.options.rootMargin,'240px 0px');
  assert.ok(observer.options.root===find(page,el=>el.className==='my-templates-grid')[0],'the 240px margin must expand the actual scrollable grid');
  observer.emit(observer.targets.slice(0,3));await flush();assert.equal(calls.length,1);
  observer.emit(observer.targets.slice(1,3),false);
  release('{"url":"data:image/jpeg;base64,AA=="}');await flush();assert.equal(calls.length,1);
  assert.equal(find(page,el=>el.tagName==='img').length,1);
  find(page,el=>el.title===pt['templates.refresh'])[0].click();await flush();assert.equal(observer.disconnected,true);
  observer.emit(observer.targets.slice(3,4));await flush();assert.equal(calls.length,1);
  cleanup();assert.equal(observers.at(-1).disconnected,true);
});

test('thumbnail LRU is bounded by count and bytes and promotes hits',async()=>{
  const {Observer,observers}=controlledObserver(),maps=[],calls=[];
  class CacheMap extends Map { constructor(...args){super(...args);maps.push(this);} }
  const templates=Array.from({length:64},(_,i)=>({name:String(i),path:`/models/${i}.dotx`}));
  let cleanup;
  const ui=await uiContext({advancedTemplateCatalog:async()=>JSON.stringify({name:'models',directory:'',folders:[],templates}),
    advancedTemplatePreview:async(_,path)=>{calls.push(path);return '{"url":"data:image/jpeg;base64,AA=="}';}},Observer,CacheMap);
  ui.page(fn=>cleanup=fn);await flush();const observer=observers[0];
  if(observer)observer.emit(observer.targets);await flush(500);
  const cache=maps[0];assert.equal(cache.size,48);assert.equal(cache.has('/models/0.dotx'),false);
  observer.emit(observer.targets,false);observer.emit([observer.targets[16]]);await flush();assert.equal(calls.length,64);
  observer.emit([observer.targets[0]]);await flush();assert.equal(calls.length,65);
  assert.equal(cache.has('/models/16.dotx'),true);assert.equal(cache.has('/models/17.dotx'),false);
  assert.ok([...cache.values()].reduce((n,url)=>n+url.length,0)<=8*1024*1024);cleanup();
});

test('large thumbnails also obey the eight MiB LRU byte budget',async()=>{
  const {Observer,observers}=controlledObserver(),maps=[];
  class CacheMap extends Map { constructor(...args){super(...args);maps.push(this);} }
  const templates=Array.from({length:4},(_,i)=>({name:String(i),path:`/large/${i}.dotx`}));let cleanup;
  const url='data:image/jpeg;base64,'+'A'.repeat(3*1024*1024);
  const ui=await uiContext({advancedTemplateCatalog:async()=>JSON.stringify({name:'models',directory:'',folders:[],templates}),advancedTemplatePreview:async()=>JSON.stringify({url})},Observer,CacheMap);
  ui.page(fn=>cleanup=fn);await flush();if(observers[0])observers[0].emit(observers[0].targets);await flush(100);
  assert.equal(maps[0].size,2);assert.ok([...maps[0].values()].reduce((n,url)=>n+url.length,0)<=8*1024*1024);cleanup();
});


test('templates use the official current language and translate native codes and chooser labels', async () => {
  const en=JSON.parse(await readFile(new URL('../locales/en-US.json',import.meta.url)));
  for (const language of ['en-US', 'pt-BR', 'pt-PT', 'unknown']) {
    const catalog=language.startsWith('pt')?pt:en, choices=[];
    let code='FORBIDDEN', cleanup;
    const ui=await uiContext({
      advancedTemplateCatalog:async()=>JSON.stringify({name:'User folder',directory:'',folders:[],templates:[]}),
      advancedTemplateChooseFolder:async(...args)=>{choices.push(args);throw Error(code);},
    }, VisibleObserver, Map, language);
    const page=ui.page(fn=>cleanup=fn);await flush();
    assert.equal(find(page,el=>el.tagName==='h2')[0].textContent,catalog['templates.title']);
    const choose=find(page,el=>el.title===catalog['templates.chooseFolder'])[0];
    for (const [value,key] of Object.entries({FORBIDDEN:'forbidden',SAVE_ROOT_FAILED:'saveFolderFailed',CHOOSER_PENDING:'chooserPending',READER_STOPPED:'readerStopped'})) {
      code=value;choose.click();await flush();
      assert.equal(find(page,el=>el.attributes.role==='status')[0].textContent,catalog['templates.'+key]);
      assert.equal(choose.disabled,false);
    }
    assert.deepEqual(JSON.parse(JSON.stringify(choices[0])),['test-secret',{prompt:catalog['templates.choosePrompt'],message:catalog['templates.chooseMessage']}]);
    cleanup();
  }
});
