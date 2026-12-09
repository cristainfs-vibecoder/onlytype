import { t } from './shared/i18n/index.js';
import { mergePaintDelta, paintValue } from './paint-state.js';
export const borderSides = [['Top', t('editor.borders.top')], ['Left', t('editor.align.left')], ['Between', t('editor.borders.between')], ['Right', t('editor.align.right')], ['Bottom', t('editor.borders.bottom')]];
export function mergeBorderChanges(previous = {}, patch) {
  const next = { ...previous };
  for (const [side, delta] of Object.entries(patch)) next[side] = delta === null ? null : { ...previous[side], ...delta, ...(delta.paint ? { paint: mergePaintDelta(previous[side]?.paint, delta.paint) } : {}) };
  return next;
}
export function borderState(snapshot, changes = {}, resolve) {
  if (!snapshot) return snapshot;
  const values = { ...snapshot.values }, sources = { ...snapshot.sources };
  for (const [side, delta] of Object.entries(changes)) {
    const key = 'Brd.' + side;
    if (delta === null) { values[key] = snapshot.inherited[key]; sources[key] = snapshot.inheritedSources[key]; continue; }
    const current = values[key] || { type: 'single', nativeValue: 1, size: .5 * 25.4 / 72, space: 0, paint: { kind: 'auto', hex: '#000000' } };
    values[key] = { ...current,
      ...('type' in delta ? { type: delta.type, nativeValue: delta.type === 'single' ? 1 : -1 } : {}),
      ...('size' in delta ? { size: delta.size * 25.4 / 72 } : {}),
      ...('space' in delta ? { space: delta.space * 25.4 / 72 } : {}),
      ...(delta.paint ? { paint: paintValue(current.paint, delta.paint, resolve) } : {}),
    };
    sources[key] = { kind: 'self' };
  }
  return { ...snapshot, values, sources };
}
