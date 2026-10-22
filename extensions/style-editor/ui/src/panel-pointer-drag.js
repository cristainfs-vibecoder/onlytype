import { resolveDropTarget } from './panel-drop-target.js';

// Reordering stays inside this iframe. Native HTML DnD can be cancelled by the
// browser host before delivering drop, so use actual pointerup + pointer capture.
export function createPanelPointerDrag(surface, list, commit) {
  const doc = surface.ownerDocument;
  const host = doc.defaultView;
  let gesture = null;
  let highlight = null;
  let blockedClick = false;
  const clearHighlight = () => {
    if (highlight) highlight.element.classList.remove(highlight.className);
    highlight = null;
  };
  const targetAt = event => {
    const target = doc.elementFromPoint(event.clientX, event.clientY);
    return target && list.contains(target) ? resolveDropTarget({ target, currentTarget: list, clientY: event.clientY }, gesture.source.kind) : null;
  };
  const finish = (event, accept) => {
    if (!gesture || (event && event.pointerId !== gesture.id)) return;
    const previous = gesture;
    const target = accept && previous.active ? targetAt(event) : null;
    gesture = null;
    surface.removeEventListener('pointermove', move);
    surface.removeEventListener('pointerup', up);
    surface.removeEventListener('pointercancel', cancelPointer);
    surface.removeEventListener('lostpointercapture', cancelPointer);
    doc.removeEventListener('keydown', keydown, true);
    host.removeEventListener('blur', cancel);
    surface.classList.remove('sp-is-dragging');
    previous.source.element.classList.remove('sp-drag-source');
    clearHighlight();
    if (surface.hasPointerCapture(previous.id)) surface.releasePointerCapture(previous.id);
    if (previous.active) {
      // A drag must not subsequently apply the style or collapse the group.
      blockedClick = true;
      if (target) commit(previous.source, target);
    }
  };
  const cancel = () => finish(null, false);
  const cancelPointer = event => finish(event, false);
  const up = event => finish(event, true);
  const keydown = event => {
    if (event.key === 'Escape' && gesture?.active) { event.preventDefault(); event.stopPropagation(); cancel(); }
  };
  const move = event => {
    if (!gesture || event.pointerId !== gesture.id) return;
    if (!(event.buttons & 1)) { cancel(); return; }
    if (!gesture.active) {
      if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 5) return;
      try { surface.setPointerCapture(gesture.id); }
      catch { cancel(); return; }
      gesture.active = true;
      doc.addEventListener('keydown', keydown, true);
      surface.classList.add('sp-is-dragging');
      gesture.source.element.classList.add('sp-drag-source');
    }
    event.preventDefault();
    const target = targetAt(event);
    const className = target?.before ? 'sp-drop-before' : 'sp-drop-after';
    if (highlight?.element === target?.element && highlight?.className === className) return;
    clearHighlight();
    if (target) { target.element.classList.add(className); highlight = { element: target.element, className }; }
  };
  // Cancellation may still be followed by the same gesture's native click.
  // Keep suppressing it until a fresh pointerdown, regardless of hold duration.
  const resetClick = () => { blockedClick = false; };
  const click = event => {
    const blocked = blockedClick;
    blockedClick = false;
    if (blocked && event.detail !== 0) { event.preventDefault(); event.stopPropagation(); }
  };
  surface.addEventListener('pointerdown', resetClick, true);
  surface.addEventListener('click', click, true);
  return {
    cancel,
    begin(event, source) {
      if (event.button !== 0 || event.isPrimary === false || event.pointerType === 'touch') return;
      cancel(); blockedClick = false;
      gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, source, active: false };
      surface.addEventListener('pointermove', move, { passive: false });
      surface.addEventListener('pointerup', up);
      surface.addEventListener('pointercancel', cancelPointer);
      surface.addEventListener('lostpointercapture', cancelPointer);
      host.addEventListener('blur', cancel);
    },
    destroy() { cancel(); blockedClick = false; surface.removeEventListener('click', click, true); surface.removeEventListener('pointerdown', resetClick, true); },
  };
}
