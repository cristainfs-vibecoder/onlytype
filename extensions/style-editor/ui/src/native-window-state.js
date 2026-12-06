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

export function setNativeWindowCollapsed(frame, collapsed, height = 56) {
  const box = frame?.closest('#id-plugin-container');
  if (!box) return;
  const attribute = 'data-style-expanded-height';
  if (collapsed) {
    if (box.getAttribute(attribute) === null) box.setAttribute(attribute, box.style.height);
    box.style.height = `${height}px`;
  } else if (box.getAttribute(attribute) !== null) {
    box.style.height = box.getAttribute(attribute);
    box.removeAttribute(attribute);
  }
}
