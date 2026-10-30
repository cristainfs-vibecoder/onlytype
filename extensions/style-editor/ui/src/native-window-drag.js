// ONLYOFFICE 10.0.0-169 disables Window's drag handlers when isCustomWindow
// hides its native header. Move that same fixed host from our own header;
// pointer capture keeps the gesture inside this iframe without an overlay.
export function installNativeWindowDrag(frame, handle) {
  const host = frame?.closest('.plugin-dialog[role="dialog"]');
  const view = frame?.ownerDocument?.defaultView;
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
  const place = (x, y) => {
    const rect = host.getBoundingClientRect();
    const style = view.getComputedStyle(host);
    const left = Math.max(0, Math.min(x, Math.max(0, view.innerWidth - rect.width)));
    const top = Math.max(0, Math.min(y, Math.max(0, view.innerHeight - rect.height)));
    host.style.left = `${parseFloat(style.left) + (left - rect.left) * host.offsetWidth / rect.width}px`;
    host.style.top = `${parseFloat(style.top) + (top - rect.top) * host.offsetHeight / rect.height}px`;
  };
  const start = event => {
    if (gesture || event.button !== 0 || event.isPrimary === false ||
      event.target.closest('button, a, input, select, textarea, [role="button"], [role="combobox"], [contenteditable="true"]')) return;
    const pointer = point(event), rect = host.getBoundingClientRect();
    gesture = { id: event.pointerId, x: pointer.x - rect.left, y: pointer.y - rect.top };
    handle.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  const move = event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    if (event.buttons === 0) { stop(event); return; }
    const pointer = point(event);
    place(pointer.x - gesture.x, pointer.y - gesture.y);
    moved = true;
  };
  const stop = event => {
    if (!gesture || event?.pointerId != null && gesture.id !== event.pointerId) return;
    const id = gesture.id;
    gesture = null;
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
  };
  const resize = () => {
    if (!moved) return;
    const rect = host.getBoundingClientRect();
    place(rect.left, rect.top);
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
