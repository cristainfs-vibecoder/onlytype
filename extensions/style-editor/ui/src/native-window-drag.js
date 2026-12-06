import { clampWindowPosition } from './native-window-state.js';

export const nativeWindowHost = frame => ({ host: frame?.closest('.plugin-dialog[role="dialog"]'), view: frame?.ownerDocument?.defaultView });

export function placeNativeWindow(host, view, x, y) {
  // Window.show animates scale(0.8)->1; measure the settled box, not the transformed one.
  host.classList?.add('notransform');
  const rect = host.getBoundingClientRect(), style = view.getComputedStyle(host);
  const { left, top } = clampWindowPosition({ left: x, top: y }, rect, { viewWidth: view.innerWidth, viewHeight: view.innerHeight });
  host.style.left = `${parseFloat(style.left) + (left - rect.left) * host.offsetWidth / rect.width}px`;
  host.style.top = `${parseFloat(style.top) + (top - rect.top) * host.offsetHeight / rect.height}px`;
  return left !== rect.left || top !== rect.top;
}

export function restoreNativeWindowPosition(host, view, saved) {
  if (saved) { placeNativeWindow(host, view, saved.left, saved.top); return; }
  host.classList?.add('notransform');
  const rect = host.getBoundingClientRect(), doc = host.ownerDocument;
  // 10.0 RightMenu owns the active plugin panel; its content may extend left of the rail.
  const panels = [doc.getElementById('right-menu'), doc.querySelector('#right-menu .plugin-panel.active')];
  let edge = view.innerWidth;
  for (const panel of panels) {
    if (!panel) continue;
    const bounds = panel.getBoundingClientRect(), style = view.getComputedStyle(panel);
    if (bounds.width > 0 && bounds.height > 0 && bounds.right > 0 && bounds.left < view.innerWidth && style.display !== 'none' && style.visibility !== 'hidden') edge = Math.min(edge, bounds.left);
  }
  placeNativeWindow(host, view, edge - 12 - rect.width, rect.top);
}

// ONLYOFFICE 10.0.0-169 disables Window's drag handlers when isCustomWindow
// hides its native header. Move that same fixed host from our own header;
// pointer capture keeps the gesture inside this iframe without an overlay.
export function installNativeWindowDrag(frame, handle, { onDrop } = {}) {
  const { host, view } = nativeWindowHost(frame);
  if (!host || !handle || !view) return () => {};

  let gesture = null;
  let moved = false;
  const previous = handle.getAttribute('data-window-draggable');
  handle.setAttribute('data-window-draggable', 'true');

  // Pointer coordinates belong to the moving child frame. Translate them on
  // every move, so the frame's new position does not produce alternating jumps.
  const point = event => {
    const rect = frame.getBoundingClientRect();
    return {
      x: rect.left + event.clientX * rect.width / frame.clientWidth,
      y: rect.top + event.clientY * rect.height / frame.clientHeight,
    };
  };
  const place = (x, y) => placeNativeWindow(host, view, x, y);
  const dropped = () => { const { left, top } = host.getBoundingClientRect(); onDrop?.({ left, top }); };
  const start = event => {
    if (gesture || event.button !== 0 || event.isPrimary === false ||
      event.target.closest('button, a, input, select, textarea, [role="button"], [role="combobox"], [contenteditable="true"]')) return;
    const pointer = point(event), rect = host.getBoundingClientRect();
    gesture = { id: event.pointerId, x: pointer.x - rect.left, y: pointer.y - rect.top, moved: false };
    handle.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  const move = event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    if (event.buttons === 0) { stop(event); return; }
    const pointer = point(event);
    if (place(pointer.x - gesture.x, pointer.y - gesture.y)) { moved = true; gesture.moved = true; }
  };
  const stop = event => {
    if (!gesture || event?.pointerId != null && gesture.id !== event.pointerId) return;
    const { id, moved: gestureMoved } = gesture;
    gesture = null;
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
    if (gestureMoved) dropped();
  };
  const resize = () => {
    if (!moved && !onDrop) return;
    const rect = host.getBoundingClientRect();
    place(rect.left, rect.top); // clamp only: a viewport change is not the user's chosen position
  };
  const events = { pointerdown: start, pointermove: move, pointerup: stop, pointercancel: stop, lostpointercapture: stop };
  for (const [type, listener] of Object.entries(events)) handle.addEventListener(type, listener);
  view.addEventListener('resize', resize);
  return () => {
    stop();
    for (const [type, listener] of Object.entries(events)) handle.removeEventListener(type, listener);
    view.removeEventListener('resize', resize);
    if (handle.getAttribute('data-window-draggable') === 'true') {
      if (previous === null) handle.removeAttribute('data-window-draggable');
      else handle.setAttribute('data-window-draggable', previous);
    }
  };
}
