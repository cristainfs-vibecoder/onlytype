export const WINDOW_SIZE = [1312, 784];
export const WINDOW_MIN_WIDTH = 912;
export const PREVIEW_MIN_WINDOW_WIDTH = 1192;

export const WINDOW_STATE_KEY = 'onlyoffice-style-editor-window-v1';

export function readWindowState(storage) {
  try {
    const state = JSON.parse(storage?.getItem(WINDOW_STATE_KEY));
    return state && typeof state === 'object' ? { collapsed: state.collapsed === true, wide: state.wide !== false } : null;
  } catch { return null; }
}

export function saveWindowState(storage, patch) {
  const state = { collapsed: false, wide: true, ...readWindowState(storage), ...patch };
  try { storage?.setItem(WINDOW_STATE_KEY, JSON.stringify({ collapsed: state.collapsed === true, wide: state.wide !== false })); } catch {}
}

export function clampWindowPosition({ left, top }, { width, height }, { viewWidth, viewHeight }) {
  return { left: Math.max(0, Math.min(left, Math.max(0, viewWidth - width))), top: Math.max(0, Math.min(top, Math.max(0, viewHeight - height))) };
}

export const shouldRestoreCollapsed = (saved, { creating, markerFontOpen }) => Boolean(saved?.collapsed && !creating && !markerFontOpen);

export function styleNativeWindow(frame, surface) {
  const host = frame?.closest('.plugin-dialog[role="dialog"]'), box = frame?.closest('#id-plugin-container');
  if (!host || !box || !surface) return;
  const style = surface.ownerDocument.defaultView.getComputedStyle(surface);
  const borderRadius = style.getPropertyValue('--radius-medium').trim();
  for (const part of [host, box.parentElement, box, frame].filter(Boolean)) Object.assign(part.style, { borderRadius, overflow: 'hidden', backgroundColor: style.backgroundColor });
}

const expanded = new WeakMap();

// Common.UI.Window fixes the host and body heights in px (_autoSize/setHeight),
// so the box alone would leave the empty window background below the header.
export function setNativeWindowCollapsed(frame, collapsed, height = 56) {
  const box = frame?.closest('#id-plugin-container');
  if (!box) return;
  const host = frame.closest('.plugin-dialog[role="dialog"]'), parts = [box, box.parentElement, host].filter(Boolean);
  if (collapsed) {
    if (!expanded.has(box)) expanded.set(box, parts.map(part => [part, part.style.height, part.style.minHeight]));
    // Keep each part's own chrome (borders, hidden native header) around the new box height.
    const extra = parts.map(part => Math.max(0, (part.offsetHeight || 0) - (box.offsetHeight || 0)));
    parts.forEach((part, index) => { part.style.height = `${height + extra[index]}px`; part.style.minHeight = '0'; });
    // ResizeWindow locks the expanded height; its native corner handles would reopen the collapsed body.
    for (const border of host?.querySelectorAll(':scope > .resize-border') || []) border.style.display = 'none';
  } else if (expanded.has(box)) {
    for (const [part, value, min] of expanded.get(box)) { part.style.height = value; part.style.minHeight = min; }
    for (const border of host?.querySelectorAll(':scope > .resize-border') || []) border.style.display = '';
    expanded.delete(box);
  }
}
