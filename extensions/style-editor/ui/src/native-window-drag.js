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

export function centerNativeWindow(host, view) {
  host.classList?.add('notransform');
  const rect = host.getBoundingClientRect(), doc = host.ownerDocument;
  const bounds = doc.getElementById('editor_sdk')?.getBoundingClientRect();
  const area = bounds?.width > 0 && bounds.height > 0 ? bounds : { left: 0, top: 0, width: view.innerWidth, height: view.innerHeight };
  placeNativeWindow(host, view, area.left + (area.width - rect.width) / 2, area.top + (area.height - rect.height) / 2);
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
