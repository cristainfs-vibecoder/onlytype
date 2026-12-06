import test from 'node:test';
import assert from 'node:assert/strict';
import { WINDOW_STATE_KEY, readWindowState, writeWindowState, clampWindowPosition, setNativeWindowCollapsed } from '../extensions/style-editor/ui/src/native-window-state.js';

test('window state round-trips through storage and tolerates unavailable or broken storage', () => {
  const data = new Map(), storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const state = { left: 72, top: 140, collapsed: true };
  assert.equal(readWindowState(storage), null);
  writeWindowState(storage, state);
  assert.deepEqual(readWindowState(storage), state);
  assert.ok(data.has(WINDOW_STATE_KEY));
  for (const invalid of ['bad', 'null', '{}', '{"left":null,"top":2}', '{"left":"4","top":2}', '{"left":1e999,"top":2}', '{"left":4,"top":1e999}']) {
    data.set(WINDOW_STATE_KEY, invalid); assert.equal(readWindowState(storage), null);
  }
  assert.equal(readWindowState(undefined), null);
  assert.equal(readWindowState({ getItem() { throw Error('Security'); } }), null);
  assert.doesNotThrow(() => writeWindowState(null, state));
  assert.doesNotThrow(() => writeWindowState({ setItem() { throw Error('Quota'); } }, state));
});

test('position clamps all edges and oversized windows to the native viewport', () => {
  const size = { width: 400, height: 300 }, view = { viewWidth: 1000, viewHeight: 800 };
  assert.deepEqual(clampWindowPosition({ left: -5, top: -10 }, size, view), { left: 0, top: 0 });
  assert.deepEqual(clampWindowPosition({ left: 900, top: 700 }, size, view), { left: 600, top: 500 });
  assert.deepEqual(clampWindowPosition({ left: 100, top: 80 }, size, view), { left: 100, top: 80 });
  assert.deepEqual(clampWindowPosition({ left: 100, top: 80 }, size, { viewWidth: 200, viewHeight: 200 }), { left: 0, top: 0 });
});

test('collapse shrinks the box, body and host and restores their exact previous inline heights', () => {
  for (const height of ['784px', '', 'calc(100vh - 20px)']) {
    const host = { style: { height: '830px', minHeight: '' }, offsetHeight: 786 };
    const body = { style: { height: '784px', minHeight: '' }, offsetHeight: 784 };
    const box = { style: { height, minHeight: '' }, parentElement: body, offsetHeight: 784 };
    const frame = { closest: selector => selector === '#id-plugin-container' ? box : selector === '.plugin-dialog[role="dialog"]' ? host : null };
    setNativeWindowCollapsed(frame, false); assert.equal(box.style.height, height);
    setNativeWindowCollapsed(frame, true);
    assert.deepEqual([box.style.height, body.style.height, host.style.height, host.style.minHeight], ['56px', '56px', '58px', '0']);
    setNativeWindowCollapsed(frame, true); setNativeWindowCollapsed(frame, false);
    assert.deepEqual([box.style.height, body.style.height, host.style.height, host.style.minHeight], [height, '784px', '830px', '']);
  }
  assert.doesNotThrow(() => setNativeWindowCollapsed(null, true));
});
