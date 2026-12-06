import test from 'node:test';
import assert from 'node:assert/strict';
import { installNativeWindowDrag, placeNativeWindow } from '../extensions/style-editor/ui/src/native-window-drag.js';

class Surface {
  listeners = new Map();
  attributes = new Map();
  captures = new Set();
  addEventListener(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, new Set()); this.listeners.get(type).add(fn); }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  emit(type, value = {}) { for (const fn of this.listeners.get(type) || []) fn(value); }
  getAttribute(key) { return this.attributes.get(key) ?? null; }
  setAttribute(key, value) { this.attributes.set(key, value); }
  removeAttribute(key) { this.attributes.delete(key); }
  setPointerCapture(id) { this.captures.add(id); }
  hasPointerCapture(id) { return this.captures.has(id); }
  releasePointerCapture(id) { this.captures.delete(id); this.emit('lostpointercapture', { pointerId: id }); }
}
function fixture(scale = 1) {
  const view = new Surface(), handle = new Surface();
  view.innerWidth = 1000 * scale; view.innerHeight = 800 * scale;
  const host = { style: { left: '100px', top: '80px' }, offsetWidth: 400, offsetHeight: 300,
    getBoundingClientRect() { return { left: parseFloat(this.style.left) * scale, top: parseFloat(this.style.top) * scale, width: 400 * scale, height: 300 * scale }; } };
  view.getComputedStyle = () => ({ ...host.style });
  const frame = { ownerDocument: { defaultView: view }, clientWidth: 400, clientHeight: 300,
    closest(selector) { assert.equal(selector, '.plugin-dialog[role="dialog"]'); return host; }, getBoundingClientRect: () => host.getBoundingClientRect() };
  const send = (type, x, y, extra = {}) => {
    const r = frame.getBoundingClientRect();
    const event = { pointerId: 1, button: 0, isPrimary: true, clientX: (x - r.left) / scale, clientY: (y - r.top) / scale, target: { closest: () => null }, preventDefault() { this.prevented = true; }, ...extra };
    handle.emit(type, event); return event;
  };
  return { view, handle, host, frame, send, position: () => [parseFloat(host.style.left), parseFloat(host.style.top)] };
}

test('captured drag follows the pointer across the moving iframe without jumps and clamps every edge', () => {
  const f = fixture(), dispose = installNativeWindowDrag(f.frame, f.handle);
  assert.equal(f.send('pointerdown', 120, 100).prevented, true);
  assert.equal(f.handle.hasPointerCapture(1), true);
  f.send('pointermove', 220, 180); assert.deepEqual(f.position(), [200, 160]);
  f.send('pointermove', 240, 190); assert.deepEqual(f.position(), [220, 170]);
  f.send('pointermove', 240, 190); assert.deepEqual(f.position(), [220, 170]);
  f.send('pointermove', 10000, 10000); assert.deepEqual(f.position(), [600, 500]);
  f.send('pointermove', -10000, -10000); assert.deepEqual(f.position(), [0, 0]);
  f.send('pointerup', 0, 0); assert.equal(f.handle.hasPointerCapture(1), false);
  f.send('pointermove', 400, 400); assert.deepEqual(f.position(), [0, 0]);
  dispose();
});

test('zoomed frame translates visual movement back into native CSS coordinates', () => {
  const f = fixture(2), dispose = installNativeWindowDrag(f.frame, f.handle);
  f.send('pointerdown', 260, 200); f.send('pointermove', 460, 400);
  assert.deepEqual(f.position(), [200, 180]);
  f.send('pointermove', 460, 400); assert.deepEqual(f.position(), [200, 180]);
  dispose();
});

test('style selector, other controls, secondary buttons and nonprimary pointers never start a drag', () => {
  const f = fixture(), dispose = installNativeWindowDrag(f.frame, f.handle);
  for (const extra of [{ target: { closest: () => ({ role: 'combobox' }) } }, { button: 2 }, { isPrimary: false }]) {
    assert.notEqual(f.send('pointerdown', 120, 100, extra).prevented, true);
    f.send('pointermove', 500, 500); assert.deepEqual(f.position(), [100, 80]);
  }
  assert.equal(f.handle.captures.size, 0); dispose();
});

test('cancellation, lost capture and cleanup end the gesture and remove all listeners', () => {
  const f = fixture(); f.handle.setAttribute('data-window-draggable', 'previous');
  const dispose = installNativeWindowDrag(f.frame, f.handle);
  f.send('pointerdown', 120, 100); f.send('pointercancel', 120, 100);
  f.send('pointermove', 500, 500); assert.deepEqual(f.position(), [100, 80]);
  f.send('pointerdown', 120, 100); f.handle.releasePointerCapture(1);
  f.send('pointermove', 500, 500); assert.deepEqual(f.position(), [100, 80]);
  f.send('pointerdown', 120, 100); dispose();
  assert.equal(f.handle.captures.size, 0);
  assert.equal(f.handle.getAttribute('data-window-draggable'), 'previous');
  assert.ok([...f.handle.listeners.values(), ...f.view.listeners.values()].every(set => set.size === 0));
});

test('resize keeps a moved window reachable but leaves the initial native placement alone', () => {
  const f = fixture(), dispose = installNativeWindowDrag(f.frame, f.handle);
  f.view.innerWidth = 500; f.view.emit('resize'); assert.deepEqual(f.position(), [100, 80]);
  f.send('pointerdown', 120, 100); f.send('pointermove', 520, 500); f.send('pointerup', 520, 500);
  f.view.innerWidth = 450; f.view.innerHeight = 350; f.view.emit('resize'); assert.deepEqual(f.position(), [50, 50]);
  f.view.innerWidth = 300; f.view.innerHeight = 200; f.view.emit('resize'); assert.deepEqual(f.position(), [0, 0]);
  dispose();
});

test('standalone renders do not create a window or a drag target', () => {
  assert.doesNotThrow(() => installNativeWindowDrag(null, null)());
  const f = fixture(); f.frame.closest = () => null;
  installNativeWindowDrag(f.frame, f.handle)(); assert.equal(f.handle.getAttribute('data-window-draggable'), null);
});

test('a hover with no pressed button ends a gesture whose release happened outside the frame', () => {
  const f = fixture(), dispose = installNativeWindowDrag(f.frame, f.handle);
  f.send('pointerdown', 120, 100);
  f.send('pointermove', 220, 180, { buttons: 1 });
  f.handle.captures.clear(); // Browser lost capture without delivering an up/cancel to this frame.
  f.send('pointermove', 800, 600, { buttons: 0 });
  assert.deepEqual(f.position(), [200, 160]);
  f.send('pointerdown', 220, 180);
  f.send('pointermove', 240, 200, { buttons: 1 });
  assert.deepEqual(f.position(), [220, 180]);
  dispose();
});

test('onDrop persists only moved gestures; resize re-clamps without persisting', () => {
  const f = fixture(), drops = [], dispose = installNativeWindowDrag(f.frame, f.handle, { onDrop: value => drops.push(value) });
  f.send('pointerdown', 120, 100); f.send('pointermove', 120, 100); f.send('pointerup', 120, 100);
  assert.deepEqual(drops, []);
  f.send('pointerdown', 120, 100); f.send('pointermove', 220, 180);
  assert.deepEqual(drops, []);
  f.send('pointerup', 220, 180);
  assert.deepEqual(drops, [{ left: 200, top: 160 }]);
  f.send('pointerdown', 220, 180); f.send('pointerup', 220, 180);
  assert.equal(drops.length, 1);
  f.view.innerWidth = 450; f.view.innerHeight = 350; f.view.emit('resize');
  assert.deepEqual(f.position(), [50, 50]);
  dispose(); assert.equal(drops.length, 1);
});

test('remembered placement is re-clamped on resize even before its first gesture', () => {
  const f = fixture(), drops = [], dispose = installNativeWindowDrag(f.frame, f.handle, { onDrop: value => drops.push(value) });
  f.view.innerWidth = 420; f.view.innerHeight = 310; f.view.emit('resize');
  assert.deepEqual(f.position(), [20, 10]); assert.deepEqual(drops, []); dispose();
});

test('placement measures the settled window, not the opening scale animation', () => {
  const f = fixture(), classes = new Set();
  f.host.classList = { add: name => classes.add(name) };
  placeNativeWindow(f.host, f.view, 0, 0);
  assert.ok(classes.has('notransform'));
  assert.deepEqual(f.position(), [0, 0]);
});

test('first open sits left of visible native right panels; saved placement always wins', async () => {
  const { restoreNativeWindowPosition } = await import('../extensions/style-editor/ui/src/native-window-drag.js');
  const f = fixture();
  let settled = false;
  f.host.classList = { add: name => { assert.equal(name, 'notransform'); settled = true; } };
  const panel = (left, width, visible = true) => ({
    style: { display: visible ? 'block' : 'none', visibility: 'visible' },
    getBoundingClientRect() { assert.equal(settled, true); return { left, right: left + width, width, height: 800 }; },
  });
  let right = panel(950, 50), plugin = panel(700, 250);
  f.host.ownerDocument = { getElementById: id => { assert.equal(id, 'right-menu'); return right; }, querySelector: selector => { assert.equal(selector, '#right-menu .plugin-panel.active'); return plugin; } };
  f.view.getComputedStyle = node => node.style;
  restoreNativeWindowPosition(f.host, f.view, null); assert.deepEqual(f.position(), [288, 80]);
  plugin = panel(700, 250, false);
  restoreNativeWindowPosition(f.host, f.view, null); assert.deepEqual(f.position(), [538, 80]);
  right = null; plugin = null;
  restoreNativeWindowPosition(f.host, f.view, null); assert.deepEqual(f.position(), [588, 80]);
  plugin = panel(300, 700);
  restoreNativeWindowPosition(f.host, f.view, null); assert.deepEqual(f.position(), [0, 80]);
  restoreNativeWindowPosition(f.host, f.view, { left: 480, top: 700 }); assert.deepEqual(f.position(), [480, 500]);
  plugin = panel(700, 250); plugin.style.visibility = 'hidden';
  restoreNativeWindowPosition(f.host, f.view, null); assert.deepEqual(f.position(), [588, 500]);
});
