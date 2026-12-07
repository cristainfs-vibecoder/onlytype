import test from 'node:test';
import assert from 'node:assert/strict';
import { WINDOW_STATE_KEY, readWindowState, saveWindowState, clampWindowPosition, setNativeWindowCollapsed, styleNativeWindow, shouldRestoreCollapsed } from '../extensions/style-editor/ui/src/native-window-state.js';

test('window state defaults and legacy positions normalize to collapsed and wide only', () => {
  for (const [state, expected] of [
    [{}, { collapsed: false, wide: true }],
    [{ left: 72, top: 140, collapsed: true }, { collapsed: true, wide: true }],
    [{ collapsed: 1, wide: 0 }, { collapsed: false, wide: true }],
    [{ collapsed: true, wide: false }, { collapsed: true, wide: false }],
  ]) assert.deepEqual(readWindowState({ getItem: () => JSON.stringify(state) }), expected);
});

test('window state round-trips through storage and tolerates unavailable or broken storage', () => {
  const data = new Map(), storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const state = { collapsed: true, wide: false };
  assert.equal(readWindowState(storage), null);
  saveWindowState(storage, {});
  assert.deepEqual(readWindowState(storage), { collapsed: false, wide: true });
  saveWindowState(storage, state);
  assert.deepEqual(readWindowState(storage), state);
  assert.deepEqual(JSON.parse(data.get(WINDOW_STATE_KEY)), state);
  saveWindowState(storage, { collapsed: false });
  assert.deepEqual(readWindowState(storage), { collapsed: false, wide: false });
  saveWindowState(storage, { wide: true });
  assert.deepEqual(readWindowState(storage), { collapsed: false, wide: true });
  for (const invalid of ['bad', 'null', 'true', '4', '"text"']) {
    data.set(WINDOW_STATE_KEY, invalid); assert.equal(readWindowState(storage), null);
  }
  assert.equal(readWindowState(undefined), null);
  assert.equal(readWindowState({ getItem() { throw Error('Security'); } }), null);
  assert.doesNotThrow(() => saveWindowState(null, state));
  assert.doesNotThrow(() => saveWindowState({ setItem() { throw Error('Quota'); } }, state));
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
    const border = { style: { display: '' } };
    const host = { style: { height: '830px', minHeight: '' }, offsetHeight: 786, querySelectorAll: selector => { assert.equal(selector, ':scope > .resize-border'); return [border]; } };
    const body = { style: { height: '784px', minHeight: '' }, offsetHeight: 784 };
    const box = { style: { height, minHeight: '' }, parentElement: body, offsetHeight: 784 };
    const frame = { closest: selector => selector === '#id-plugin-container' ? box : selector === '.plugin-dialog[role="dialog"]' ? host : null };
    setNativeWindowCollapsed(frame, false); assert.equal(box.style.height, height);
    setNativeWindowCollapsed(frame, true);
    assert.deepEqual([box.style.height, body.style.height, host.style.height, host.style.minHeight, border.style.display], ['56px', '56px', '58px', '0', 'none']);
    setNativeWindowCollapsed(frame, true); setNativeWindowCollapsed(frame, false);
    assert.deepEqual([box.style.height, body.style.height, host.style.height, host.style.minHeight, border.style.display], [height, '784px', '830px', '', '']);
  }
  assert.doesNotThrow(() => setNativeWindowCollapsed(null, true));
});

test('only a saved collapsed state without a blocking mode restores collapsed', () => {
  for (const saved of [null, { collapsed: false }, { collapsed: true }]) {
    for (const creating of [false, true]) for (const markerFontOpen of [false, true]) {
      assert.equal(shouldRestoreCollapsed(saved, { creating, markerFontOpen }), Boolean(saved?.collapsed && !creating && !markerFontOpen));
    }
  }
});

test('the own host, body, container and iframe share the surface token and live theme background', () => {
  const host = { style: {}, querySelectorAll: () => [] }, body = { style: {} }, box = { style: {}, parentElement: body }, otherHost = { style: {} };
  const frame = { style: {}, closest: selector => selector === '#id-plugin-container' ? box : host };
  let backgroundColor = 'rgb(255, 255, 255)', radius = '8px';
  const surface = { ownerDocument: { defaultView: { getComputedStyle: () => ({ getPropertyValue: key => { assert.equal(key, '--radius-medium'); return radius; }, backgroundColor }) } } };
  for (const color of ['rgb(255, 255, 255)', 'rgb(32, 32, 32)']) {
    backgroundColor = color; styleNativeWindow(frame, surface);
    for (const part of [host, body, box, frame]) assert.deepEqual([part.style.borderRadius, part.style.overflow, part.style.backgroundColor], [radius, 'hidden', color]);
    setNativeWindowCollapsed(frame, true); styleNativeWindow(frame, surface); setNativeWindowCollapsed(frame, false);
    assert.equal(host.style.borderRadius, radius);
  }
  radius = '12px'; styleNativeWindow(frame, surface); assert.equal(host.style.borderRadius, radius);
  assert.deepEqual(otherHost.style, {});
  assert.doesNotThrow(() => styleNativeWindow(null, surface));
});
