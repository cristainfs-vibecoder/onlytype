import { pointToMM, mmToPoints } from './paragraph-properties.js';
import { mergePaintDelta, mergeShadingDelta } from './paint-state.js';
import { mergeBorderChanges } from './border-state.js';
import { inheritEditableFeatures } from './brazil-authoring.js';
import { decodeFeatures } from './font-features.js';

function mergeTableChanges(previous = {}, patch) {
  const next = { ...previous };
  for (const [area, delta] of Object.entries(patch)) {
    next[area] = { ...previous[area], ...delta };
    for (const key of ['background','tableBackground']) if (key in delta) next[area][key] = mergeShadingDelta(previous[area]?.[key],delta[key]);
    const borders=Object.fromEntries(Object.entries(delta).filter(([key])=>key.startsWith('border.')));
    const merged=mergeBorderChanges(previous[area],borders);
    for (const key of Object.keys(borders)) next[area][key] = merged[key];
    if ('textColor' in delta) next[area].textColor = mergePaintDelta(previous[area]?.textColor, delta.textColor);
  }
  return next;
}

export function mergePropertyDraft(current = {}, patch) {
  const textNative = { ...current.textNative };
  const textLeaves = { ...fields, highlight: 'HighLight', language: 'Lang.Val', fontFeatures: 'FontFeatures' };
  // Public basic setters run before typed leaves. A later basic edit replaces
  // earlier edits to its own leaves; a subsequent script edit can refine it.
  for (const key of Object.keys(patch)) {
    if (key === 'fontFamily') {
      delete textNative['RFonts.Ascii']; delete textNative['RFonts.HAnsi'];
      continue;
    }
    const path = textLeaves[key];
    if (!path) continue;
    for (const leaf of Object.keys(textNative)) if (leaf === path || leaf.startsWith(path + '.')) delete textNative[leaf];
  }
  Object.assign(textNative, patch.textNative);
  const result = { ...current, ...patch,
    ...(patch.styleMeta ? { styleMeta: { ...current.styleMeta, ...patch.styleMeta } } : {}),
    ...(patch.paragraphNative ? { paragraphNative: { ...current.paragraphNative, ...patch.paragraphNative } } : {}),
    ...('textPaint' in patch ? { textPaint: mergePaintDelta(current.textPaint, patch.textPaint) } : {}),
    ...Object.fromEntries(['textShading', 'paragraphShading'].filter(key => key in patch).map(key => [key, mergeShadingDelta(current[key], patch[key])])),
    ...(patch.borderChanges ? { borderChanges: mergeBorderChanges(current.borderChanges, patch.borderChanges) } : {}),
    ...(patch.tableChanges ? { tableChanges: mergeTableChanges(current.tableChanges, patch.tableChanges) } : {}),
  };
  if (Object.keys(textNative).length) result.textNative = textNative;
  else delete result.textNative;
  return result;
}

export function mergeLevelChanges(changes = [], patch) {
  const current = changes.find(item => item.index === patch.index) || { index: patch.index };
  const next = { ...current, ...patch, ...(patch.properties ? { properties: mergePropertyDraft(current.properties, patch.properties) } : {}) };
  return [...changes.filter(item => item.index !== patch.index), next].sort((a, b) => a.index - b.index);
}

const fields = { fontSize: 'FontSize', bold: 'Bold', italic: 'Italic', underline: 'Underline', strike: 'Strikeout', doubleStrike: 'DStrikeout', caps: 'Caps', smallCaps: 'SmallCaps', tracking: 'Spacing', position: 'Position', vertAlign: 'VertAlign' };
const scripts = ['baseline', 'subscript', 'superscript'];
export function inheritMarkerFormatting(settings) {
  const features = inheritEditableFeatures(settings, Object.keys(decodeFeatures(settings)));
  if (settings === '') features.fontFeatures = null;
  const textNative = Object.fromEntries(['RFonts.Ascii', 'RFonts.HAnsi', 'FontSize', 'Bold', 'Italic', 'Underline', 'Strikeout', 'Caps', 'SmallCaps', 'VertAlign', 'Spacing', 'Position'].map(key => [key, null]));
  return { ...features, textNative: { ...textNative, ...features.textNative }, highlight: null, textPaint: null, textShading: null };
}
export function markerValues(values) {
  return { ...Object.fromEntries(Object.entries(fields).map(([key, path]) => [key, values[path]])),
    fontFamily: values['RFonts.Ascii']?.resolved || values['RFonts.Ascii']?.name || values['RFonts.HAnsi']?.resolved || values['RFonts.HAnsi']?.name,
    fontSize: values.FontSize == null ? undefined : values.FontSize * 2,
    tracking: values.Spacing == null ? 0 : mmToPoints(values.Spacing) * 20,
    position: values.Position == null ? 0 : mmToPoints(values.Position) * 2,
    vertAlign: scripts[values.VertAlign] || 'baseline', highlight: values.HighLight || 'none',
  };
}

export function markerSources(sources) {
  return { ...Object.fromEntries(Object.entries(fields).map(([key, path]) => [key, sources[path]])), fontFamily: ['Ascii', 'HAnsi'].map(slot => sources['RFonts.' + slot]).find(source => source?.kind === 'self') || sources['RFonts.Ascii'], highlight: sources.HighLight };
}

export function markerPatch(patch) {
  const native = { ...patch.textNative }, result = {};
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'textNative') continue;
    if (key === 'fontFamily') {
      for (const slot of ['Ascii', 'HAnsi']) native['RFonts.' + slot] = value === null ? null : { name: value };
    } else if (key in fields) native[fields[key]] = value === null ? null : key === 'fontSize' ? value / 2 : key === 'tracking' ? value / 20 * pointToMM : key === 'position' ? value / 2 * pointToMM : key === 'vertAlign' ? scripts.indexOf(value) : value;
    else result[key] = value;
  }
  if (Object.keys(native).length) result.textNative = native;
  return result;
}
