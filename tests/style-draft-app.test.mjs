import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { transformSync } from '../extensions/style-editor/ui/node_modules/esbuild/lib/main.js';
import * as windowState from '../extensions/style-editor/ui/src/native-window-state.js';
import * as drafts from '../extensions/style-editor/ui/src/style-draft-set.js';
import * as tabs from '../extensions/style-editor/ui/src/tabs-state.js';
import * as pages from '../extensions/style-editor/ui/src/style-pages.js';
import { mergePropertyDraft, mergeLevelChanges } from '../extensions/style-editor/ui/src/numbering-draft-state.js';
import { nameError } from '../extensions/style-editor/ui/src/general.js';
import { writeStyleBatch } from '../extensions/style-editor/ui/src/style-apply-batch.js';
import { affectsStyleOrganization, withStyleOrganization } from '../extensions/style-editor/ui/src/panel-organization-storage.js';
import { nativeWindowHost } from '../extensions/style-editor/ui/src/native-window-drag.js';

const source = await readFile(new URL('../extensions/style-editor/ui/src/App.jsx', import.meta.url), 'utf8');
const script = transformSync(source.replace(/^import .*;\n/gm, '').replace(/^const root = [\s\S]*/m, ''), { loader: 'jsx', jsxFactory: 'h', jsxFragment: 'Fragment' }).code;
const nativeTabs = { values: [], inherited: [], defaults: [], types: { Left: 1, Center: 2, Right: 3 }, leaders: { None: 0, Dot: 1 } };

// Execute the actual component/hooks and handlers, replacing only rendering and the host.
function harness({ invalid = [], failed = [] } = {}) {
  const hooks = [], effects = [], events = new Map(), writes = [], validations = [], closes = [];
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
    initial: clone(snapshots.get('Base')), URLSearchParams, location: { search: '' },
    document: { getElementById: () => ({}), documentElement: { dataset: {} } },
    Asc: { plugin: { theme: {}, windowID: 'dialog', attachEvent: (name, fn) => events.set(name, fn), detachEvent: name => events.delete(name), executeMethod() {}, sendToPlugin: (...args) => closes.push(args) } },
    nativeFontSource: () => null, editorThemeType: () => 'light', labelNativePluginWindow: () => () => {}, nativePropertyState: () => ({}), numberingKind: () => 'numbered',
    readStyle: () => {}, readNumbering: () => {}, readNumberingLevel: () => {},
    writeStyle: (api, scope) => {
      writes.push(scope.styleName);
      if (failed.includes(scope.styleName)) return { error: 'Falha de gravação' };
      const snapshot = snapshots.get(scope.styleName);
      if (scope.styleChanges.name) { snapshots.delete(scope.styleName); snapshot.name = scope.styleChanges.name; snapshots.set(snapshot.name, snapshot); }
      return { saved: true, name: snapshot.name };
    },
    affectsStyleOrganization, withStyleOrganization: (api, scope) => withStyleOrganization(api, scope, () => null), nativeWindowHost,
    retryStyleLock: operation => operation(),
    runStyleCommand: async (api, command, scopes) => { actions++; return command(api, scopes, true); },
    writeStyleBatch: (api, scopes, write) => writeStyleBatch(api, scopes, write, () => null),
    createNativePreviewScene: (host, prepared) => prepared.snapshot,
    readNativeSceneStyle: (host, scene) => scene,
    pointToMM: 25.4 / 72,
  };
  function useMemoCallback(fn, deps) { return useMemo(() => fn, deps); }
  for (const match of source.matchAll(/^import \{ (.+) \} from/gm)) for (const name of match[1].split(', ')) if (!(name in context)) context[name] = name;
  for (const name of ['Dialog', 'AlertDialog', 'Menu']) context[name] = Object.fromEntries(['Root', 'Portal', 'Popup', 'Backdrop', 'Title', 'Close', 'Trigger', 'Positioner', 'Item'].map(part => [part, name + '.' + part]));
  context.window = context;
  context.parent = { AscBuilder: { Word: { Api: { GetDocument: () => ({}) } } } };
  context.readStyleData = (host, command, scope) => {
    if (command === context.readStyle) return clone(snapshots.get(scope.styleName));
    if (command === context.readNumbering) return { lists: [{ id: 'list', definition: 'list', levels: [] }], current: { id: 'list', level: 0 } };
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
  return { context, events, render, component, button, find, switchStyle, edit, click, activate, writes, validations, closes, get actions() { return actions; } };
}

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
