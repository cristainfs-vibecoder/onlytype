import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { createPanelPointerDrag } from '../extensions/style-editor/ui/src/panel-pointer-drag.js';

class Target {
  handlers = new Map();
  classes = new Set();
  classList = { add: key => this.classes.add(key), remove: key => this.classes.delete(key) };
  addEventListener(type, handler) { if (!this.handlers.has(type)) this.handlers.set(type, new Set()); this.handlers.get(type).add(handler); }
  removeEventListener(type, handler) { this.handlers.get(type)?.delete(handler); if (!this.handlers.get(type)?.size) this.handlers.delete(type); }
  fire(type, properties = {}) {
    const event = { type, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: 20, clientY: 20, detail: 1,
      preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }, ...properties };
    for (const handler of [...this.handlers.get(type) || []]) handler(event);
    return event;
  }
}
function fixture() {
  const surface = new Target(), doc = new Target(), host = new Target(), source = new Target();
  doc.defaultView = host; surface.ownerDocument = doc;
  let captured = null, point;
  surface.setPointerCapture = id => captured = id;
  surface.hasPointerCapture = id => captured === id;
  surface.releasePointerCapture = () => { captured = null; };
  const row = new Target(); row.dataset = { styleKey: 'destination' }; row.getBoundingClientRect = () => ({ top: 40, bottom: 80, height: 40 });
  const list = { dataset: { groupId: '_all' }, contains: element => element === point && point === row,
    querySelector: () => null, querySelectorAll: () => [row] };
  row.closest = selector => selector === '[data-style-key]' ? row : list;
  point = row; doc.elementFromPoint = () => point;
  const commits = [], drag = createPanelPointerDrag(surface, list, (...args) => commits.push(args));
  const begin = () => drag.begin({ pointerId: 1, pointerType: 'mouse', button: 0, clientX: 20, clientY: 20 }, { kind: 'style', key: 'source', element: source });
  return { surface, doc, host, source, row, commits, drag, begin, outside: () => point = null, captured: () => captured,
    assertIdle() { assert.equal(surface.handlers.size, 2, 'only idle click and fresh-pointer guards remain'); assert.equal(doc.handlers.size, 0); assert.equal(host.handlers.size, 0); assert.equal(captured, null); assert.equal(surface.classes.size, 0); assert.equal(source.classes.size, 0); assert.equal(row.classes.size, 0); } };
}

test('an actual pointer release commits placement without requiring native drop', () => {
  const f = fixture(); f.begin();
  f.surface.fire('pointermove', { clientY: 75 });
  assert.equal(f.captured(), 1);
  assert.ok(f.row.classes.has('sp-drop-after'));
  f.surface.fire('pointerup', { clientY: 75, buttons: 0 });
  assert.equal(f.commits.length, 1); assert.equal(f.commits[0][0].key, 'source'); assert.equal(f.commits[0][1].style, 'destination'); assert.equal(f.commits[0][1].before, false);
  assert.equal(f.surface.fire('click', { clientY: 75 }).defaultPrevented, true, 'drag does not apply a style');
  f.assertIdle(); f.drag.destroy(); assert.equal(f.surface.handlers.size, 0);
});

test('a simple click or sub-threshold jitter remains a normal click', () => {
  const f = fixture(); f.begin(); f.surface.fire('pointermove', { clientY: 22 }); f.surface.fire('pointerup', { clientY: 22, buttons: 0 });
  assert.equal(f.commits.length, 0); assert.equal(f.surface.fire('click').defaultPrevented, undefined); f.assertIdle(); f.drag.destroy();
});

for (const reason of ['Escape', 'pointercancel', 'lostpointercapture', 'blur', 'released-without-up']) test(`${reason} cancels instead of guessing a drop`, () => {
  const f = fixture(); f.begin(); f.surface.fire('pointermove', { clientY: 75 });
  if (reason === 'Escape') f.doc.fire('keydown', { key: 'Escape' });
  else if (reason === 'blur') f.host.fire('blur');
  else if (reason === 'released-without-up') f.surface.fire('pointermove', { buttons: 0 });
  else f.surface.fire(reason);
  f.surface.fire('pointerup', { clientY: 75, buttons: 0 });
  assert.equal(f.commits.length, 0); assert.equal(f.surface.fire('click').defaultPrevented, true, 'cancelled drag cannot activate its source');
  f.surface.fire('pointerdown'); assert.equal(f.surface.fire('click').defaultPrevented, undefined, 'fresh intentional click remains usable'); f.assertIdle(); f.drag.destroy();
});

test('release outside the panel cancels; a foreign pointer cannot complete the drag', () => {
  const f = fixture(); f.begin(); f.surface.fire('pointermove', { clientY: 75 });
  f.surface.fire('pointerup', { pointerId: 2, clientY: 75 }); assert.equal(f.captured(), 1);
  f.outside(); f.surface.fire('pointerup', { clientY: 75, buttons: 0 }); assert.equal(f.commits.length, 0); f.assertIdle(); f.drag.destroy();
});

test('destroy during an active drag removes capture and all handlers without committing', () => {
  const f = fixture(); f.begin(); f.surface.fire('pointermove', { clientY: 75 }); f.drag.destroy();
  assert.equal(f.commits.length, 0); assert.equal(f.surface.handlers.size, 0); assert.equal(f.doc.handlers.size, 0); assert.equal(f.host.handlers.size, 0); assert.equal(f.captured(), null);
});

test('right clicks, touch scrolls and non-primary pointers do not start reordering', () => {
  const f = fixture();
  for (const properties of [{ button: 2 }, { pointerType: 'touch' }, { isPrimary: false }]) {
    f.drag.begin({ button: 0, pointerType: 'mouse', ...properties }, {});
    f.surface.fire('pointermove', { clientY: 75 }); f.surface.fire('pointerup'); assert.equal(f.commits.length, 0); f.assertIdle();
  }
  f.drag.destroy();
});


test('Escape keeps the trailing click blocked until a fresh pointer press', () => {
  const f = fixture(); f.begin(); f.surface.fire('pointermove', { clientX: 45 });
  f.doc.fire('keydown', { key: 'Escape' });
  f.surface.fire('pointerup', { buttons: 0 });
  assert.equal(f.surface.fire('click').defaultPrevented, true);
  f.surface.fire('pointerdown');
  assert.equal(f.surface.fire('click').defaultPrevented, undefined);
  f.drag.destroy();
});


test('a pending click does not intercept Escape before a drag starts', () => {
  const f = fixture(); f.begin();
  assert.equal(f.doc.handlers.size, 0, 'keyboard hook is installed only during an actual drag');
  assert.equal(f.doc.fire('keydown', { key: 'Escape' }).defaultPrevented, undefined);
  f.surface.fire('pointerup', { buttons: 0 });
  assert.equal(f.surface.fire('click').defaultPrevented, undefined);
  f.assertIdle(); f.drag.destroy();
});

test('an external release cancels an active gesture without guessing a destination', () => {
  const f = fixture(); f.begin(); f.surface.fire('pointermove', { clientY: 75 });
  f.drag.cancel();
  assert.equal(f.commits.length, 0);
  assert.equal(f.surface.fire('click').defaultPrevented, true);
  f.assertIdle(); f.drag.destroy();
});

test('the native external mouse-up callback cancels the controller and restores the previous handler on unmount', async () => {
  const source = await readFile(new URL('../extensions/style-editor/ui/src/StylePanel.jsx', import.meta.url), 'utf8');
  const start = source.indexOf('  useEffect(() => {\n    const controller = createPanelPointerDrag');
  const end = source.indexOf('\n  }, []);', start) + '\n  }, []);'.length;
  assert(start >= 0 && end > start);
  let cleanup, cancelled = 0, destroyed = 0, previousCalls = 0;
  const plugin = { onExternalMouseUp() { assert.equal(this, plugin); previousCalls++; } };
  const previous = plugin.onExternalMouseUp;
  const context = { Asc: { plugin }, panel: { current: {} }, list: { current: {} }, pointerDrag: { current: null },
    useEffect: callback => { cleanup = callback(); },
    createPanelPointerDrag: () => ({ cancel: () => cancelled++, destroy: () => destroyed++ }) };
  runInNewContext(source.slice(start, end), context);
  plugin.onExternalMouseUp();
  assert.equal(cancelled, 1); assert.equal(previousCalls, 1);
  cleanup();
  assert.equal(plugin.onExternalMouseUp, previous); assert.equal(destroyed, 1); assert.equal(context.pointerDrag.current, null);
});
