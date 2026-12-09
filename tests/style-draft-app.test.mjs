import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from './style-i18n-fixture.mjs';
import { readFile } from 'node:fs/promises';

import * as windowState from '../extensions/style-editor/ui/src/native-window-state.js';
import * as drafts from '../extensions/style-editor/ui/src/style-draft-set.js';
import * as tabs from '../extensions/style-editor/ui/src/tabs-state.js';
import * as pages from '../extensions/style-editor/ui/src/style-pages.js';
import { mergePropertyDraft, mergeLevelChanges } from '../extensions/style-editor/ui/src/numbering-draft-state.js';
import { nameError } from '../extensions/style-editor/ui/src/general.js';
import { writeStyleBatch, assertStyleWritable, rebaseNumbering } from '../extensions/style-editor/ui/src/style-apply-batch.js';
import { affectsStyleOrganization, withStyleOrganization } from '../extensions/style-editor/ui/src/panel-organization-storage.js';
import { editorThemeType } from '../extensions/style-editor/ui/src/theme-state.js';
import * as windowDrag from '../extensions/style-editor/ui/src/native-window-drag.js';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles('extensions/style-editor/ui/node_modules');
describe('style-draft-app', { skip }, async () => {
const { transformSync } = await import('../extensions/style-editor/ui/node_modules/esbuild/lib/main.js');

const source = await readFile(new URL('../extensions/style-editor/ui/src/App.jsx', import.meta.url), 'utf8');
const script = transformSync(source.replace(/^import .*;\n/gm, '').replace('export function init', 'function init').replace(/^const root = [\s\S]*/m, ''), { loader: 'jsx', jsxFactory: 'h', jsxFragment: 'Fragment' }).code;
const nativeTabs = { values: [], inherited: [], defaults: [], types: { Left: 1, Center: 2, Right: 3 }, leaders: { None: 0, Dot: 1 } };

// Execute the actual component/hooks and handlers, replacing only rendering and the host.
function harness({ invalid = [], failed = [], canEdit = true, commandWait, search = '', inheritedList = false, numberingData } = {}) {
  const hooks = [], effects = [], events = new Map(), windowEvents = new Map(), timers = new Map(), writes = [], validations = [], closes = [];
  let cursor = 0, changed = false, tree, actions = 0;
  const catalog = ['Base', 'Filho', 'Outro'].map((name, index) => ({ id: String(index), name, type: 'paragraph', ...(index === 1 ? { base: '0' } : {}) }));
  const snapshots = new Map(catalog.map(item => [item.name, { ...item, catalog, definition: item.id, values: {}, nativeTabs }]));
  const clone = value => structuredClone(value);
  const useRef = initial => hooks[cursor++] ||= { current: initial };
  const useState = initial => {
    const index = cursor++;
    hooks[index] ||= { value: typeof initial === 'function' ? initial() : initial };
    return [hooks[index].value, next => {
      next = typeof next === 'function' ? next(hooks[index].value) : next;
      if (!Object.is(hooks[index].value, next)) { hooks[index].value = next; changed = true; }
    }];
  };
  const same = (a, b) => a && b && a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
  const useMemo = (fn, deps) => {
    const index = cursor++;
    if (!hooks[index] || !same(hooks[index].deps, deps)) hooks[index] = { deps, value: fn() };
    return hooks[index].value;
  };
  const useEffect = (fn, deps) => {
    const index = cursor++;
    if (!hooks[index] || !same(hooks[index].deps, deps)) effects.push(() => { hooks[index]?.cleanup?.(); hooks[index] = { deps, cleanup: fn() }; });
  };
  const h = (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity).filter(value => value !== false && value != null) });
  const context = { h, useRef, useState, useMemo, useEffect, useCallback: useMemoCallback, ...drafts, ...tabs, ...pages, ...windowState, mergePropertyDraft, mergeLevelChanges, nameError,
    addEventListener: (type, fn) => windowEvents.set(type, fn), removeEventListener: type => windowEvents.delete(type),
    setTimeout: (fn, delay) => { assert.equal(delay, 120); const id = Symbol(); timers.set(id, fn); return id; }, clearTimeout: id => timers.delete(id),
    initial: clone(snapshots.get('Base')), URLSearchParams, location: { search },
    document: { getElementById: () => ({}), documentElement: { dataset: {} } },
    Asc: { plugin: { theme: {}, windowID: 'dialog', attachEvent: (name, fn) => events.set(name, fn), detachEvent: name => events.delete(name), executeMethod() {}, sendToPlugin: (...args) => closes.push(args) } },
    nativeFontSource: () => null, editorThemeType, labelNativePluginWindow: () => () => {}, nativePropertyState: () => ({}), numberingKind: () => 'hierarchy',
    nativeNumberingLevels: () => Array.from({ length: 9 }, () => ({})),
    readStyle: () => {}, readNumbering: () => {}, readNumberingLevel: () => {},
    writeStyle: (api, scope) => {
      writes.push(scope.styleName);
      if (failed.includes(scope.styleName)) return { error: 'Falha de gravação' };
      const snapshot = snapshots.get(scope.styleName);
      if (scope.styleChanges.name) { snapshots.delete(scope.styleName); snapshot.name = scope.styleChanges.name; snapshots.set(snapshot.name, snapshot); }
      return { saved: true, name: snapshot.name };
    },
    affectsStyleOrganization, withStyleOrganization: (api, scope) => withStyleOrganization(api, scope, () => null), ...windowDrag,
    retryStyleLock: operation => operation(),
    runStyleCommand: async (api, command, scopes) => { actions++; if (commandWait) await commandWait; return command(api, scopes, true); },
    assertStyleWritable, rebaseNumbering,
    writeStyleBatch: (api, scopes, write) => writeStyleBatch(api, scopes, write, () => null),
    createNativePreviewScene: (host, prepared) => prepared.snapshot,
    readNativeSceneStyle: (host, scene) => scene,
    pointToMM: 25.4 / 72,
  };
  function useMemoCallback(fn, deps) { return useMemo(() => fn, deps); }
  for (const match of source.matchAll(/^import \{ (.+) \} from/gm)) for (const name of match[1].split(', ')) if (!(name in context)) context[name] = name;
  for (const name of ['Dialog', 'AlertDialog', 'Menu']) context[name] = Object.fromEntries(['Root', 'Portal', 'Popup', 'Backdrop', 'Title', 'Close', 'Trigger', 'Positioner', 'Item'].map(part => [part, name + '.' + part]));
  context.window = context;
  context.parent = { AscBuilder: { Word: { Api: { GetDocument: () => ({ Document: { CanEdit: () => canEdit }, GetStyle: name => snapshots.has(name) ? { GetName: () => name } : null }) } } } };
  context.readStyleData = (host, command, scope) => {
    if (command === context.readStyle) { if (!snapshots.has(scope.styleName)) throw Error('Escolha um estilo.'); return clone(snapshots.get(scope.styleName)); }
    if (command === context.readNumbering) {
      if (numberingData) return clone(numberingData(scope, writes));
      const inherited = 'base' in scope ? scope.base === 'Base' : scope.styleName === 'Filho';
      return { lists: [{ id: 'list', definition: 'list', levels: [] }],
        current: !inheritedList || !scope.newStyle && scope.styleName === 'Base' ? { id: 'list', level: 0 } : inherited ? { id: 'list', level: 2, inheritedFrom: 'Base' } : null };
    }
    if (command === context.readNumberingLevel) return { nativeTabs, styles: [] };
    if (scope.stylePreview) return { snapshot: clone(snapshots.get(scope.styleName)) };
    validations.push(scope.styleName);
    if (invalid.includes(scope.styleName)) throw Error('Inválido');
    return { validated: true };
  };
  vm.createContext(context); vm.runInContext(script, context);
  const render = () => {
    for (let count = 0; count < 10; count++) {
      cursor = 0; changed = false; tree = vm.runInContext('App({ initial })', context);
      while (effects.length) effects.shift()();
      if (!changed) return tree;
    }
    throw Error('Render did not settle');
  };
  const nodes = (node = tree) => node && typeof node === 'object' ? [node, ...node.children.flatMap(child => nodes(child))] : [];
  const text = node => typeof node === 'object' ? node.children.map(text).join('') : String(node);
  const find = predicate => { const node = nodes().find(predicate); assert.ok(node, 'control exists'); return node; };
  const component = name => find(node => node.type === name);
  const button = label => find(node => ['Button', 'Menu.Item'].includes(node.type) && text(node) === label);
  const switchStyle = async name => { await find(node => node.props.label === 'Selecionar estilo').props.onValueChange(name); render(); };
  const edit = patch => { component('GeneralPanel').props.onChange(patch); render(); };
  const click = async label => { await button(label).props.onClick(); render(); };
  const activate = async page => { await find(node => node.props.id === 'tab-' + page).props.onClick(); render(); };
  render();
  return { context, events, windowEvents, timers, snapshots, render, unmount: () => hooks.forEach(hook => hook?.cleanup?.()), component, button, find, switchStyle, edit, click, activate, writes, validations, closes, get actions() { return actions; } };
}

test('the child presents its inherited list while own-list and suppression drafts stay separate', async () => {
  const f = harness({ inheritedList: true });
  await f.switchStyle('Filho');
  await f.activate('numbering');
  const props = () => f.component('ListEditor').props;
  const select = kind => { props().onListTypeChange(kind); f.render(); };
  assert.equal(props().list.id, 'list');
  assert.equal(props().inherited.active, true);
  assert.equal(props().inherited.name, 'Base');
  assert.equal(props().index, 2);
  assert.equal(props().read.snapshot, undefined);
  assert.equal(props().draft, undefined);

  select('hierarchy');
  assert.equal(props().list.id, '__new__');
  assert.equal(props().inherited.active, false);
  assert.equal(props().draft.levelChanges, undefined);
  select('none');
  assert.equal(props().list, undefined);
  assert.equal(props().draft.remove, true);
  select('inherited');
  assert.equal(props().list.id, 'list');
  assert.equal(props().index, 2);
  assert.equal(props().draft, undefined);
  assert.deepEqual(f.writes, []);
});

test('changing the base refreshes the inherited list before applying the style', async () => {
  const f = harness({ inheritedList: true });
  await f.switchStyle('Outro');
  await f.activate('numbering');
  assert.equal(f.component('ListEditor').props.list, undefined);
  await f.activate('general');
  f.edit({ base: 'Base' });
  await f.activate('numbering');
  assert.equal(f.component('ListEditor').props.inherited.name, 'Base');
  assert.equal(f.component('ListEditor').props.index, 2);
  await f.activate('general');
  f.edit({ base: null });
  await f.activate('numbering');
  assert.equal(f.component('ListEditor').props.list, undefined);
  assert.deepEqual(f.writes, []);
});

test('a new paragraph style can show inherited numbering before its first apply', async () => {
  const f = harness({ inheritedList: true, search: '?newStyle=1' });
  f.component('GeneralPanel').props.onTypeChange('paragraph');
  f.render();
  f.edit({ base: 'Base', name: 'Novo' });
  await f.activate('numbering');
  const props = f.component('ListEditor').props;
  assert.equal(props.inherited.name, 'Base');
  assert.equal(props.index, 2);
  assert.deepEqual(f.writes, []);
});

test('App stashes both pending tab forms, restores page state and marks both selector entries', async () => {
  const f = harness();
  await f.activate('tabs');
  f.component('TabsPanel').props.onEditorChange({ position: 72 }); f.render();
  await f.activate('numbering');
  f.component('ListEditor').props.onTabFormChange({ position: null, pending: true, editor: { position: 36, alignment: 'Left', leader: 'None' } }); f.render();
  await f.switchStyle('Filho'); await f.activate('general'); f.edit({ bold: true }); await f.switchStyle('Base');
  const list = f.component('ListEditor').props;
  assert.equal(list.tabForm.pending, false);
  assert.equal(list.draft.levelChanges[0].properties.tabChanges[0].position, 12.7);
  const selector = f.find(node => node.props.label === 'Selecionar estilo');
  assert.equal(selector.props.options.filter(item => item.badge === 'alterado').length, 2);
  await f.activate('tabs');
  assert.equal(f.component('TabsPanel').props.pending, false);
  assert.equal(f.component('TabsPanel').props.editor.position, 72);
  assert.equal(f.component('TabsPanel').props.state.values[0].position, 25.4);
});

test('App ignores outside dismissal, confirms close with multiple drafts and cancels the confirmation', async () => {
  const f = harness(); f.edit({ bold: true }); await f.switchStyle('Filho'); f.edit({ italic: true });
  let cancelled = 0;
  for (const reason of ['outside-press', 'focus-out']) f.component('Dialog.Root').props.onOpenChange(false, { reason, cancel: () => cancelled++ });
  assert.equal(cancelled, 2); assert.equal(f.closes.length, 0);
  for (const close of [() => f.context.Asc.plugin.button(), () => f.events.get('styleDialogRequestClose')(), () => f.component('Dialog.Root').props.onOpenChange(false, { reason: 'escape-key', cancel() {} })]) {
    close(); f.render(); assert.equal(f.component('AlertDialog.Root').props.open, true); assert.equal(f.closes.length, 0);
    f.component('AlertDialog.Root').props.onOpenChange(false); f.render();
  }
  f.context.Asc.plugin.button(); f.render(); await f.click('Descartar e fechar'); assert.equal(f.closes.length, 1);
});

test('App applies validated drafts in one command, retains failures and keeps OK open', async () => {
  const f = harness({ invalid: ['Outro'], failed: ['Filho'] });
  f.edit({ bold: true }); await f.switchStyle('Filho'); f.edit({ italic: true }); await f.switchStyle('Outro'); f.edit({ bold: false });
  await f.click('OK');
  assert.deepEqual(f.validations, ['Base', 'Filho', 'Outro']); assert.deepEqual(f.writes, ['Base', 'Filho']); assert.equal(f.actions, 1); assert.equal(f.closes.length, 0);
  const options = f.find(node => node.props.label === 'Selecionar estilo').props.options;
  assert.equal(options.find(item => item.value === 'Base').badge, undefined);
  assert.equal(options.filter(item => item.badge).length, 2);
  assert.equal(f.component('GeneralPanel').props.draft.bold, false);
  const status = f.find(node => node.props.role === 'status');
  assert.match(status.children.join(''), /Não foi possível aplicar Filho: Falha de gravação/);
  assert.match(status.children.join(''), /Não foi possível aplicar Outro: Inválido/);
});

test('App handles one pending other style, discard current/all, and a successful OK', async () => {
  const f = harness(); f.edit({ bold: true }); await f.switchStyle('Filho');
  assert.equal(f.button('Descartar em Filho').props.disabled, true);
  assert.equal(f.find(node => node.props.role === 'status').children.join(''), '1 estilo alterado · Base');
  f.edit({ italic: true }); await f.click('Descartar em Filho');
  assert.equal(Object.keys(f.component('GeneralPanel').props.draft).length, 0);
  await f.click('Descartar nos 1 estilos');
  assert.equal(f.button('Aplicar').props['aria-disabled'], true);
  f.edit({ bold: true }); await f.switchStyle('Base'); f.edit({ italic: true });
  await f.click('OK'); assert.equal(f.actions, 1); assert.equal(f.closes.length, 1);
});


test('App collapses to its header, applies the single draft and expands for the style selector', async () => {
  const f = harness(); f.edit({ bold: true });
  f.find(node => node.props.label === 'Recolher').props.onClick(); f.render();
  assert.equal(f.find(node => node.props.label === 'Expandir').props['aria-expanded'], false);
  assert.equal(f.find(node => node.props.role === 'status').children.join(''), '1 estilo alterado');
  await f.click('Aplicar tudo'); assert.deepEqual(f.writes, ['Base']); assert.equal(f.closes.length, 0);
  f.find(node => node.props.label === 'Selecionar estilo').props.onOpenChange(true); f.render();
  assert.equal(f.find(node => node.props.label === 'Recolher').props['aria-expanded'], true);
  assert.ok(f.component('GeneralPanel'));
  f.edit({ italic: true }); f.context.Asc.plugin.button();
  assert.equal(f.closes.length, 1); assert.equal(f.component('AlertDialog.Root').props.open, false);
});

test('App receives forwarded theme changes while keeping the direct callback and detaches on unmount', () => {
  const f = harness();
  f.events.get('styleDialogTheme')({ type: 'light' }); f.render();
  assert.equal(f.context.document.documentElement.dataset.theme, 'light');
  f.events.get('styleDialogTheme')({ Type: 'dark' }); f.render();
  assert.equal(f.context.document.documentElement.dataset.theme, 'dark');
  f.context.Asc.plugin.onThemeChanged({ type: 'light' }); f.render();
  assert.equal(f.context.document.documentElement.dataset.theme, 'light');
  f.unmount(); assert.equal(f.events.has('styleDialogTheme'), false); assert.equal(f.events.has('styleDialogSwitch'), false); assert.equal(f.context.Asc.plugin.onThemeChanged, undefined);
});

test('App ignores selector, panel switches, discard, collapse and close while a batch is busy', async () => {
  let resume;
  const commandWait = new Promise(resolve => { resume = resolve; });
  const f = harness({ commandWait }); f.edit({ bold: true }); await f.switchStyle('Filho'); f.edit({ italic: true });
  const apply = f.button('Aplicar tudo').props.onClick(); f.render();
  assert.equal(f.find(node => node.props.label === 'Selecionar estilo').props.disabled, true);
  assert.equal(f.find(node => node.props.label === 'Recolher').props.disabled, true);
  assert.equal(f.button('Aplicar tudo').props.disabled, true); assert.equal(f.button('OK').props.disabled, true);
  for (const label of ['Descartar em Filho', 'Descartar nos 2 estilos']) { assert.equal(f.button(label).props.disabled, true); await f.click(label); }
  f.find(node => node.props.label === 'Recolher').props.onClick(); f.render();
  assert.ok(f.find(node => node.props.label === 'Recolher'));
  await f.switchStyle('Outro'); f.events.get('styleDialogSwitch')({ name: 'Outro' }); f.render();
  assert.equal(f.find(node => node.props.label === 'Selecionar estilo').props.value, 'Filho');
  await f.click('OK'); f.context.Asc.plugin.button(); f.events.get('styleDialogRequestClose')(); f.render();
  assert.equal(f.closes.length, 0); assert.equal(f.actions, 1);
  resume(); await apply; f.render(); assert.deepEqual(f.writes, ['Base', 'Filho']);
});

test('removed and externally renamed drafts stay pending with named failures while other styles apply', async () => {
  for (const missingCurrent of [false, true]) for (const renamed of [false, true]) {
    const f = harness(); f.edit({ bold: true }); await f.switchStyle('Filho'); f.edit({ italic: true });
    const name = missingCurrent ? 'Filho' : 'Base';
    const old = f.snapshots.get(name); f.snapshots.delete(name);
    if (renamed) f.snapshots.set('Renomeado', { ...old, name: 'Renomeado' });
    await f.click('OK');
    assert.deepEqual(f.writes, [missingCurrent ? 'Base' : 'Filho']); assert.equal(f.closes.length, 0);
    assert.match(f.find(node => node.props.role === 'status').children.join(''), new RegExp('Estilo não encontrado: ' + name));
    assert.equal(f.find(node => node.props.label === 'Selecionar estilo').props.options.find(item => item.value === name).badge, 'alterado');
    if (missingCurrent) assert.equal(f.component('GeneralPanel').props.draft.italic, true);
  }
});

test('read-only apply and apply-all retain drafts, display a message and start no native command', async () => {
  for (const multi of [false, true]) {
    const f = harness({ canEdit: false }); f.edit({ bold: true });
    if (multi) { await f.switchStyle('Filho'); f.edit({ italic: true }); }
    await f.click(multi ? 'Aplicar tudo' : 'Aplicar');
    assert.equal(f.actions, 0); assert.deepEqual(f.writes, []); assert.equal(f.closes.length, 0);
    assert.match(f.find(node => node.props.role === 'status').children.join(''), /não permite editar estilos/);
    assert.equal(f.component('GeneralPanel').props.draft[multi ? 'italic' : 'bold'], true);
  }
});

test('Escape belonging to Menu or Select only dismisses the popup, then a plain Escape confirms close', async () => {
  const f = harness(); f.edit({ bold: true }); await f.switchStyle('Filho'); f.edit({ italic: true });
  let cancelled = 0;
  for (const event of [{ defaultPrevented: true }, ...['menu', 'listbox', 'combobox'].map(role => ({ target: { closest: selector => selector.includes('[role=' + role + ']') ? {} : null } }))]) {
    f.component('Dialog.Root').props.onOpenChange(false, { reason: 'escape-key', event, cancel: () => cancelled++ }); f.render();
    assert.equal(f.component('AlertDialog.Root').props.open, false); assert.equal(f.closes.length, 0);
  }
  assert.equal(cancelled, 4);
  f.component('Dialog.Root').props.onOpenChange(false, { reason: 'escape-key', event: { target: { closest: () => null } }, cancel() {} }); f.render();
  assert.equal(f.component('AlertDialog.Root').props.open, true);
});

test('attach restores a collapsed window through the button path, but creation always opens expanded', () => {
  for (const search of ['', '?newStyle=1']) {
    const f = harness({ search });
    const saved = { collapsed: true, wide: false }, states = [];
    f.context.parent.localStorage = { getItem: () => JSON.stringify(saved), setItem: (key, value) => states.push(JSON.parse(value)) };
    const host = { style: { left: '0px', top: '0px', height: '786px', minHeight: '' }, offsetWidth: 400, offsetHeight: 786,
      classList: { add() {} }, ownerDocument: { getElementById: () => null }, querySelectorAll: () => [], getBoundingClientRect() { return { left: parseFloat(this.style.left), top: parseFloat(this.style.top), width: 400, height: parseFloat(this.style.height) }; } };
    const body = { style: { height: '784px', minHeight: '' }, offsetHeight: 784 }, box = { style: { height: '784px', minHeight: '' }, offsetHeight: 784, parentElement: body };
    const view = { innerWidth: 1000, innerHeight: 900, getComputedStyle: node => node.style, addEventListener() {}, removeEventListener() {} };
    const frame = { style: {}, ownerDocument: { defaultView: view }, closest: selector => selector === '#id-plugin-container' ? box : host };
    f.context.frameElement = frame;
    const node = { ownerDocument: { defaultView: { getComputedStyle: () => ({ getPropertyValue: () => '8px', backgroundColor: 'rgb(32, 32, 32)' }) } }, querySelector: () => null };
    f.component('Dialog.Popup').props.ref(node); f.render();
    assert.equal(host.style.left, '300px'); assert.equal(host.style.top, '57px'); // centered; the saved spot is not reused
    if (search) {
      assert.equal(host.style.height, '786px'); assert.equal(states.length, 0);
      assert.equal(f.find(node => node.props.label === 'Recolher').props.disabled, true);
    } else {
      assert.equal(box.style.height, '56px'); assert.equal(host.style.height, '58px');
      assert.equal(f.find(node => node.props.label === 'Expandir').props['aria-expanded'], false);
      assert.deepEqual(states.at(-1), { collapsed: true, wide: false });
      f.find(node => node.props.label === 'Selecionar estilo').props.onOpenChange(true); f.render();
      assert.equal(host.style.height, '786px'); assert.equal(box.style.height, '784px');
      assert.equal(states.at(-1).collapsed, false);
    }
    f.component('Dialog.Popup').props.ref(null);
  }
});

test('dialog resize debounces preview width persistence and cleans up on unmount', () => {
  const f = harness(), data = new Map([[windowState.WINDOW_STATE_KEY, JSON.stringify({ collapsed: true, wide: true })]]);
  f.context.parent.localStorage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const flush = () => { for (const fn of f.timers.values()) fn(); f.timers.clear(); };
  for (const [width, wide] of [[1191, false], [1192, true], [1312, true]]) {
    f.context.innerWidth = width;
    f.windowEvents.get('resize')(); f.windowEvents.get('resize')();
    assert.equal(f.timers.size, 1);
    flush();
    assert.deepEqual(JSON.parse(data.get(windowState.WINDOW_STATE_KEY)), { collapsed: true, wide });
  }
  f.context.innerWidth = 912; f.windowEvents.get('resize')();
  f.unmount();
  assert.equal(f.windowEvents.has('resize'), false); assert.equal(f.timers.size, 0);
  flush(); assert.deepEqual(JSON.parse(data.get(windowState.WINDOW_STATE_KEY)), { collapsed: true, wide: true });
});

test('new header controls precede body and footer, with accessible collapse state and native Menu items', async () => {
  const f = harness(); f.edit({ bold: true }); await f.switchStyle('Filho'); f.edit({ italic: true });
  const popup = f.component('Dialog.Popup');
  assert.equal(popup.children[0].type, 'header');
  const content = popup.children[1].children;
  assert.equal(content[0].props.className, 'sd-body'); assert.equal(content[1].type, 'footer');
  assert.equal(f.find(node => node.props.className === 'sd-drag-grip').props['aria-hidden'], 'true');
  assert.equal(f.find(node => node.props.label === 'Recolher').props['aria-expanded'], true);
  for (const label of ['Descartar em Filho', 'Descartar nos 2 estilos']) {
    assert.equal(f.button(label).type, 'Menu.Item'); assert.equal(f.button(label).props.disabled, false);
    assert.equal(f.button(label).props.tabIndex, undefined); // Base UI owns roving focus and keyboard selection.
  }
  const css = await readFile(new URL('../extensions/style-editor/ui/src/dialog.css', import.meta.url), 'utf8');
  assert.match(css, /\.sd-dialog-header>\.icon-button:focus-visible, \.sd-discard-menu \[role=menuitem\]:focus-visible \{ outline:var\(--focus-ring\); outline-offset:var\(--focus-offset-inset\); \}/);
});

test('preview-specific preparation remains lazy until the preview requests it at a nonzero width', () => {
  const f=harness(); f.edit({bold:true});
  const request=f.component('NativePreview').props.request;
  assert.equal(typeof request,'function');
  assert.equal(request().scope.stylePreview,true);
});


for (const page of ['numbering', 'general']) test('Apply all refreshes the current shared list after applying only another style and keeps the editing level from ' + page, async () => {
  const reads = [];
  const f = harness({ numberingData: (scope, writes) => {
    reads.push(scope.styleName);
    const updated = writes.includes('Base');
    return { lists: [{ id: 'list', definition: updated ? 'new' : 'old', levels: [], bindings: updated ? ['Base', 'Filho'] : [] }],
      current: { id: 'list', level: updated ? 3 : 0, ...(updated ? { inheritedFrom: 'Base' } : {}) } };
  } });
  f.edit({ bold: true });
  await f.switchStyle('Filho');
  await f.activate('numbering');
  f.component('ListEditor').props.onIndexChange(5); f.render();
  const before = reads.length;
  await f.activate(page);
  await f.click('Aplicar tudo');
  await f.activate('numbering');
  assert.deepEqual(f.writes, ['Base']);
  assert.equal(reads.length, before + 1);
  const props = f.component('ListEditor').props;
  assert.equal(props.list.definition, 'new');
  assert.deepEqual(Array.from(props.list.bindings), ['Base', 'Filho']);
  assert.equal(props.bindingLevel, 3);
  assert.equal(props.inherited.name, 'Base');
  assert.equal(props.index, 5);
});

test('a new numbering style with a base starts empty and level edits never target the source list', async () => {
  const f = harness({ search: '?newStyle=1' });
  f.component('GeneralPanel').props.onTypeChange('numbering'); f.render();
  f.edit({ base: 'Base', name: 'Nova lista' });
  await f.activate('numbering');
  let props = f.component('ListEditor').props;
  assert.equal(props.list, undefined);
  assert.equal(props.draft, undefined);
  props.onListTypeChange('hierarchy'); f.render();
  props = f.component('ListEditor').props;
  props.onLevelChange({ index: 0, text: '%1)' }); f.render();
  props = f.component('ListEditor').props;
  assert.equal(props.list.id, '__new__');
  assert.notEqual(props.draft.id, 'list');
  assert.equal(props.draft.create, 'numbered');
  assert.deepEqual(f.writes, []);
});


test('a base change clears the level retained by Apply all before numbering is opened',async()=>{
 const f=harness({numberingData:scope=>({lists:[{id:'list',definition:'list',levels:[]}],current:{id:'list',level:scope.base==='Base'?2:0,...(scope.base==='Base'?{inheritedFrom:'Base'}:{})}})});
 f.edit({bold:true});await f.switchStyle('Outro');await f.activate('numbering');
 f.component('ListEditor').props.onIndexChange(5);f.render();
 await f.activate('general');await f.click('Aplicar tudo');
 f.edit({base:'Base'});await f.activate('numbering');
 assert.equal(f.component('ListEditor').props.index,2);
 assert.equal(f.component('ListEditor').props.inherited.name,'Base');
});

test('Apply all keeps its success message and cached numbering when the current style was removed',async()=>{
 const reads=[];
 const f=harness({numberingData:scope=>{
  reads.push(scope.styleName);
  if(!f.snapshots.has(scope.styleName))throw Error('Numeração de estilo removido');
  return {lists:[{id:'list',definition:'list',levels:[]}],current:{id:'list',level:0}};
 }});
 f.edit({bold:true});await f.switchStyle('Filho');await f.activate('numbering');
 const before=reads.length;f.snapshots.delete('Filho');
 await f.click('Aplicar tudo');
 assert.deepEqual(f.writes,['Base']);
 assert.equal(f.find(node=>node.props.role==='status').children.join(''),'Estilo aplicado');
 assert.equal(reads.length,before);
 assert.equal(f.component('ListEditor').props.list.id,'list');
});

});
