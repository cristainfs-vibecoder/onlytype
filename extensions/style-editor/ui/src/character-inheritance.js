import { t } from './shared/i18n/index.js';
import { effectiveFeatures } from './font-features.js';
export const characterKeys = ['fontFamily', 'fontSize', 'color', 'bold', 'italic', 'underline', 'strike', 'doubleStrike', 'caps', 'smallCaps', 'vertAlign', 'highlight', 'tracking', 'position', 'language'];
export const inheritAllCharacters = () => Object.fromEntries([...characterKeys, 'fontFeatures'].map(key => [key, null]));
const rawFields = { fontSize: 'sz', bold: 'b', italic: 'i', underline: 'u', strike: 'strike', doubleStrike: 'dstrike', caps: 'caps', smallCaps: 'smallCaps', tracking: 'spacing', position: 'position', vertAlign: 'vertAlign', highlight: 'highlight' };
const fallback = { bold: false, italic: false, underline: false, strike: false, doubleStrike: false, caps: false, smallCaps: false, tracking: 0, position: 0, vertAlign: 'baseline', highlight: 'none' };
export function sourceLabel(source) {
  if (source?.kind === 'mixed') return source.properties?.map(item => item.label + ': ' + sourceLabel(item.source)).join('; ') || t('inheritance.mixed');
  if (source?.kind === 'self') return source.owner === 'level' ? t('inheritance.definedLevel') : t('inheritance.definedStyle');
  if (source?.kind === 'base' && source.name) return t('inheritance.from', [source.name]);
  if (source?.kind === 'linked' && source.name) return t('inheritance.linked', [source.name]);
  if (source?.kind === 'paragraph') return source.name ? t('inheritance.paragraphNamed', [source.name]) : t('inheritance.paragraph');
  if (source?.kind === 'level') return t('inheritance.listLevel', [source.level + 1]);
  if (source?.kind === 'document') return t('inheritance.document');
  return t('inheritance.unavailable');
}

export function groupPropertySource(properties, activeKey) {
  if (activeKey) return properties.find(item => item.key === activeKey)?.source;
  return properties.every(item => JSON.stringify(item.source) === JSON.stringify(properties[0].source)) ? properties[0].source : { kind: 'mixed', properties };
}

export function characterState(snapshot, draft = {}) {
  const inheritedValues = { ...snapshot.inheritedValues };
  const inheritedSources = { ...snapshot.inheritedSources };
  let inheritedFontFeatures = snapshot.inheritedFontFeatures;
  if ('base' in draft) {
    Object.assign(inheritedValues, snapshot.paragraphValues);
    for (const key of characterKeys) { inheritedValues[key] = snapshot.paragraphValues?.[key]; inheritedSources[key] = { kind: 'paragraph' }; }
    inheritedFontFeatures = snapshot.paragraphFontFeatures;
    const chain = [], visited = new Set();
    let parent = snapshot.catalog.find(item => item.name === draft.base);
    while (parent && !visited.has(parent.id)) { visited.add(parent.id); chain.unshift(parent); parent = snapshot.catalog.find(item => item.id === parent.base); }
    for (const item of chain) {
      const raw = item.text || {}, entries = {};
      inheritedFontFeatures = effectiveFeatures(inheritedFontFeatures, raw.fontFeatures);
      for (const [key, field] of Object.entries(rawFields)) if (raw[field] != null) entries[key] = raw[field];
      if (raw.rFonts && Object.keys(raw.rFonts).some(key => key !== 'hint')) entries.fontFamily = raw.rFonts.ascii || raw.rFonts.hAnsi;
      if (raw.lang?.val != null) entries.language = raw.lang.val;
      if (raw.color) entries.color = raw.color.auto ? 'auto' : [raw.color.r, raw.color.g, raw.color.b].every(Number.isFinite) ? '#' + [raw.color.r, raw.color.g, raw.color.b].map(v => v.toString(16).padStart(2, '0')).join('') : undefined;
      for (const [key, value] of Object.entries(entries)) { inheritedValues[key] = value; inheritedSources[key] = { kind: 'base', id: item.id, name: item.name }; }
    }
  }
  const values = { ...snapshot.values, ...draft }, sources = { ...snapshot.propertySources };
  for (const key of characterKeys) {
    if (key in draft && draft[key] !== null) sources[key] = { kind: 'self' };
    else if (draft[key] === null || sources[key]?.kind !== 'self') {
      if (snapshot.propertySources || key in draft) values[key] = inheritedValues[key] ?? fallback[key];
      sources[key] = inheritedSources[key] || { kind: 'paragraph' };
    }
  }
  return { values, sources, inheritedFontFeatures };
}
