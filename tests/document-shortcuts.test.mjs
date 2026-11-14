import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const desktop = readFileSync(new URL('../native/Desktop.swift', import.meta.url), 'utf8');
const origin = 'http://localhost:8102';

function editorFrame({ url = origin + '/10.0.0-test/web-apps/apps/documenteditor/main/index.html', modal = false } = {}) {
  const state = { search: '', grid: false, marks: false, tableLines: true, headings: false };
  let onKeyDown;
  const gridBox = { click() { state.grid = !state.grid; } };
  const toolbar = {
    api: { get_ShowParaMarks: () => state.marks, get_ShowTableEmptyLine: () => state.tableLines },
    toolbar: { mnuNonPrinting: { items: ['characters', 'table'].map(value => ({ value, setChecked() {} })) } },
    onMenuNonPrintingToggle(_, item, value) {
      if (item.value === 'characters') state.marks = value;
      else if (item.value === 'table') state.tableLines = value;
    },
  };
  const leftMenu = {
    leftMenu: { btnNavigation: { isActive: () => state.headings, isDisabled: () => false } },
    onShortcut(action) { state.search = action; },
    onShowHideNavigation(value) { state.headings = value; },
  };
  const controllers = { Main: { _isDocReady: true }, LeftMenu: leftMenu, Toolbar: toolbar };
  const script = desktop.match(/private static func documentShortcuts[^\n]+\n\s*#"""\n([\s\S]*?)\n\s*"""#/)?.[1];
  const DE = { getController: name => controllers[name] };
  if (script) runInNewContext(script.replaceAll('\\#(engineOrigin.absoluteString)', origin), {
    URL,
    location: new URL(url),
    addEventListener(type, callback) { if (type === 'keydown') onKeyDown = callback; },
    document: { querySelector: selector => selector === '.local-grid-toggle input' ? gridBox : null },
    Common: { Utils: { ModalWindow: { isVisible: () => modal } } },
    DE,
    window: { DE },
  });
  function press(key, modifiers = {}) {
    const event = {
      key, metaKey: true, ...modifiers,
      preventDefault() { this.defaultPrevented = true; },
      stopImmediatePropagation() {},
    };
    onKeyDown?.(event);
    return Boolean(event.defaultPrevented);
  }
  return { state, press };
}

test('the macOS document frame routes Command F/G/8/T/H to the corresponding editor actions', () => {
  const { state, press } = editorFrame();
  assert.equal(press('f'), true);
  assert.equal(state.search, 'replace');
  for (const [key, property, on] of [['g', 'grid', true], ['8', 'marks', true], ['t', 'tableLines', false], ['h', 'headings', true]]) {
    assert.equal(press(key), true);
    assert.equal(state[property], on);
    assert.equal(press(key), true);
    assert.equal(state[property], !on);
  }
});

test('document shortcuts leave other origins, other frames, modals and modified chords alone', () => {
  assert.equal(editorFrame({ url: 'https://example.test/web-apps/apps/documenteditor/main/index.html' }).press('h'), false);
  assert.equal(editorFrame({ url: origin + '/web-apps/apps/spreadsheeteditor/main/index.html' }).press('f'), false);
  assert.equal(editorFrame({ modal: true }).press('f'), false);
  const { press } = editorFrame();
  for (const modifiers of [{ metaKey: false, ctrlKey: true }, { shiftKey: true }, { altKey: true }, { isComposing: true }])
    assert.equal(press('h', modifiers), false);
  assert.equal(press('b'), false);
});

test('holding a shortcut does not toggle the editor action repeatedly', () => {
  const { state, press } = editorFrame();
  press('g');
  assert.equal(press('g', { repeat: true }), true);
  assert.equal(state.grid, true);
});
