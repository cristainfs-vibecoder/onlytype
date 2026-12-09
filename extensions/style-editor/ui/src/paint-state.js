import { t } from './shared/i18n/index.js';
export const themeRoles = [['bg1', t('editor.colors.background1')], ['tx1', t('editor.colors.text1')], ['bg2', t('editor.colors.background2')], ['tx2', t('editor.colors.text2')], ...Array.from({ length: 6 }, (_, index) => ['accent' + (index + 1), t('editor.colors.accent', [index + 1])]), ['hlink', t('editor.colors.hyperlink')], ['folHlink', t('editor.colors.visitedLink')], ['dk1', t('editor.colors.dark1')], ['dk2', t('editor.colors.dark2')], ['lt1', t('editor.colors.light1')], ['lt2', t('editor.colors.light2')]];
export const shadingDensities = [0, 5, 10, 12, 15, 20, 25, 30, 35, 37, 40, 45, 50, 55, 60, 62, 65, 70, 75, 80, 85, 87, 90, 95, 100];

export function mergePaintDelta(previous, patch) {
  if (patch === null || 'hex' in patch || 'auto' in patch) return patch;
  return { ...(previous && !('hex' in previous) && !('auto' in previous) ? previous : {}), ...patch };
}
export function mergeShadingDelta(previous, patch) {
  if (patch === null || patch.none) return patch;
  const next = { ...(previous && !previous.none ? previous : {}), ...patch };
  for (const key of ['base', 'foreground']) if (patch[key]) next[key] = mergePaintDelta(previous?.[key], patch[key]);
  return next;
}
export function paintValue(current, delta, resolve) {
  if (!delta) return current;
  if ('hex' in delta) return { kind: 'rgb', hex: delta.hex.toLowerCase() };
  if (delta.auto) return { kind: 'auto', hex: '#000000' };
  const next = { ...current, kind: 'theme', theme: delta.theme || current?.theme, mods: current?.kind === 'theme' ? current.mods || [] : [], tint: current?.kind === 'theme' ? current.tint : 0 };
  if ('tint' in delta) {
    const t = delta.tint;
    next.mods = next.mods.filter(modifier => !['lumMod', 'lumOff', 'wordTint', 'wordShade'].includes(modifier.name)).concat(t < 0 ? [{ name: 'lumMod', val: Math.trunc((1 + t) * 100000) }] : t > 0 ? [{ name: 'lumMod', val: Math.trunc((1 - t) * 100000) }, { name: 'lumOff', val: Math.trunc(t * 100000) }] : []);
    next.tint = t;
  }
  next.hex = resolve?.(next);
  return next;
}
export function shadingValue(current, delta, resolve) {
  if (!delta) return current;
  if (delta.none) return { ...current, none: true, nativeValue: 1 };
  const next = { ...current, none: false, density: current?.none ? 0 : current?.density ?? 0, ...('density' in delta ? { density: delta.density } : {}) };
  for (const key of ['base', 'foreground']) if (delta[key]) next[key] = paintValue(current?.[key], delta[key], resolve);
  return next;
}
export function paintPropertyState(state, path, delta, resolve) {
  if (!state || delta === undefined) return state;
  const value = delta === null ? state.inherited[path] : (path === 'Shd' ? shadingValue : paintValue)(state.values[path], delta, resolve);
  return { ...state, values: { ...state.values, [path]: value }, sources: { ...state.sources, [path]: delta === null ? state.inheritedSources[path] : { kind: 'self' } } };
}
export function shadingSample(shading, density) {
  const rgb = (value, fallback) => /^#[a-f0-9]{6}$/i.test(value || '') ? value.slice(1).match(/../g).map(part => parseInt(part, 16)) : fallback;
  const base = rgb(shading?.base?.hex, [255, 255, 255]), foreground = rgb(shading?.foreground?.hex, [0, 0, 0]);
  // Same integer mix as CDocumentShd.private_GetPctShdColor; not opacity/texture.
  return '#' + base.map((channel, index) => Math.floor(foreground[index] * density / 100 + channel * (1 - density / 100)).toString(16).padStart(2, '0')).join('');
}

// Color wells use the installed SDK's color calculation on a disposable native
// fill. This neither writes the document nor approximates theme luminosity in CSS.
export function resolveNativePaint(host, paint) {
  if (paint.kind !== 'theme') return paint.hex;
  const api = host.AscBuilder?.Word?.Api;
  if (!api?.CreateTextPr || !host.AscFormat?.CColorMod) return undefined;
  const properties = api.CreateTextPr();
  properties.SetColor(api.ThemeColor(paint.theme));
  const fill = properties.TextPr.Unifill;
  for (const modifier of paint.mods) fill.fill.color.addColorMod(new host.AscFormat.CColorMod(modifier.name, modifier.val));
  const document = api.GetDocument().Document;
  fill.check(document.Get_Theme(), document.Get_ColorMap());
  const rgba = fill.getRGBAColor();
  return '#' + [rgba.R, rgba.G, rgba.B].map(value => value.toString(16).padStart(2, '0')).join('');
}
