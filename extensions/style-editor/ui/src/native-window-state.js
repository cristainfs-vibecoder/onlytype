export const WINDOW_STATE_KEY = 'onlyoffice-style-editor-window-v1';

export function readWindowState(storage) {
  try {
    const state = JSON.parse(storage?.getItem(WINDOW_STATE_KEY));
    return state && Number.isFinite(state.left) && Number.isFinite(state.top) ? { left: state.left, top: state.top, collapsed: state.collapsed === true } : null;
  } catch { return null; }
}

export function writeWindowState(storage, state) {
  try { storage?.setItem(WINDOW_STATE_KEY, JSON.stringify(state)); } catch {}
}

export function clampWindowPosition({ left, top }, { width, height }, { viewWidth, viewHeight }) {
  return { left: Math.max(0, Math.min(left, Math.max(0, viewWidth - width))), top: Math.max(0, Math.min(top, Math.max(0, viewHeight - height))) };
}

const expanded = new WeakMap();

// Common.UI.Window fixes the host and body heights in px (_autoSize/setHeight),
// so the box alone would leave the empty window background below the header.
export function setNativeWindowCollapsed(frame, collapsed, height = 56) {
  const box = frame?.closest('#id-plugin-container');
  if (!box) return;
  const parts = [box, box.parentElement, frame.closest('.plugin-dialog[role="dialog"]')].filter(Boolean);
  if (collapsed) {
    if (!expanded.has(box)) expanded.set(box, parts.map(part => [part, part.style.height, part.style.minHeight]));
    // Keep each part's own chrome (borders, hidden native header) around the new box height.
    const extra = parts.map(part => Math.max(0, (part.offsetHeight || 0) - (box.offsetHeight || 0)));
    parts.forEach((part, index) => { part.style.height = `${height + extra[index]}px`; part.style.minHeight = '0'; });
  } else if (expanded.has(box)) {
    for (const [part, value, min] of expanded.get(box)) { part.style.height = value; part.style.minHeight = min; }
    expanded.delete(box);
  }
}
