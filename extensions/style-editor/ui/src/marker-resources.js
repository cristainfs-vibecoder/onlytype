import { t } from './shared/i18n/index.js';
import { editableFeature } from './brazil-authoring.js';
import { changeFeature, decodeFeatures, ligatureFlags, ligaturePreferences, effectiveFeatures } from './font-features.js';

export function markerResourceChange(state, tag, value) {
  const own = state?.own?.FontFeatures;
  return value === 'inherit' && tag in ligatureFlags
    ? inheritMarkerLigature(state?.own?.Ligatures, own, effectiveFeatures(state?.inherited?.FontFeatures, own), tag)
    : { fontFeatures: changeFeature(own, tag, value) };
}

export const resourceCategories = [
  { value: 'ligatures', label: t('editor.resources.ligatures'), tags: 'liga clig dlig hlig' },
  { value: 'numbers', label: t('editor.resources.numbers'), tags: 'onum lnum pnum tnum zero frac afrc numr dnom sinf ordn nalt' },
  { value: 'case', label: t('editor.resources.casePosition'), tags: 'smcp c2sc pcap c2pc sups subs case cpsp titl unic ital' },
  { value: 'alternates', label: t('editor.resources.alternates'), tags: 'calt swsh cswh salt aalt hist ornm' },
  { value: 'adjustments', label: t('editor.resources.adjustments'), tags: 'kern lfbd rtbd opbd' },
];
export function resourcePage(offered, category, page) {
  const tags = resourceCategories.find(item => item.value === category)?.tags.split(' ') || [];
  if (category === 'alternates') tags.push(...[...new Set((offered || [])
    .filter(feature => /^ss\d{2}$/.test(feature.tag) && editableFeature(feature))
    .map(feature => feature.tag))].sort());
  const available = tags.map(tag => offered?.find(item => item.tag === tag && editableFeature(item))).filter(Boolean);
  const pages = Math.max(1, Math.ceil(available.length / 6)), index = Math.max(0, Math.min(pages - 1, page));
  return { features: available.slice(index * 6, index * 6 + 6), index, pages, count: available.length };
}
export function inheritMarkerLigature(mask, ownSettings, compiledSettings, tag) {
  const tags = decodeFeatures(ownSettings), flags = ligaturePreferences(mask, compiledSettings);
  if (mask != null) for (const name of Object.keys(ligatureFlags)) if (name !== tag && tags[name] == null) tags[name] = flags[name] ? 1 : 0;
  delete tags[tag];
  return { textNative: { Ligatures: null }, fontFeatures: Object.keys(tags).length ? Object.keys(tags).sort().map(name => name + '=' + tags[name]).join(';') : null };
}
