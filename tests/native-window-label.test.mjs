import test from 'node:test';
import assert from 'node:assert/strict';
import { labelNativePluginWindow } from '../extensions/style-editor/ui/src/native-window-label.js';

class Element {
  constructor(attributes = {}) { this.attributes = new Map(Object.entries(attributes)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  setAttribute(name, value) { this.attributes.set(name, value); }
  removeAttribute(name) { this.attributes.delete(name); }
}

test('plugin names its own frame and native modal and restores the previous attributes on unmount', () => {
  const frame = new Element({ title: 'Existing frame title' }), dialog = new Element();
  frame.closest = selector => { assert.equal(selector, '.plugin-dialog[role="dialog"]'); return dialog; };
  const restore = labelNativePluginWindow(frame, 'Editar estilo');
  assert.equal(frame.getAttribute('title'), 'Editar estilo');
  assert.equal(dialog.getAttribute('aria-label'), 'Editar estilo');
  restore();
  assert.equal(frame.getAttribute('title'), 'Existing frame title');
  assert.equal(dialog.getAttribute('aria-label'), null);
});

test('label cleanup preserves a newer owner and tolerates a standalone preview without a native frame', () => {
  const frame = new Element(); frame.closest = () => null;
  const restore = labelNativePluginWindow(frame, 'Editar estilo');
  frame.setAttribute('title', 'New owner');
  restore();
  assert.equal(frame.getAttribute('title'), 'New owner');
  assert.doesNotThrow(() => labelNativePluginWindow(null, 'Editar estilo')());
});
