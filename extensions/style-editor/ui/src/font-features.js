import { t } from './shared/i18n/index.js';
const names = { liga: t('editor.features.liga'), clig: t('editor.features.clig'), dlig: t('editor.features.dlig'), hlig: t('editor.features.hlig'), calt: t('editor.features.calt'), kern: t('editor.features.kern'), onum: t('editor.features.onum'), lnum: t('editor.features.lnum'), pnum: t('editor.features.pnum'), tnum: t('editor.features.tnum'), zero: t('editor.features.zero'), frac: t('editor.features.frac'), numr: t('editor.features.numr'), dnom: t('editor.features.dnom'), smcp: t('editor.smallCaps'), c2sc: t('editor.features.c2sc'), pcap: t('editor.features.pcap'), c2pc: t('editor.features.c2pc'), sups: t('editor.features.sups'), subs: t('editor.features.subs'), sinf: t('editor.features.sinf'), ordn: t('editor.numbering.ordinal'), swsh: t('editor.features.swsh'), cswh: t('editor.features.cswh'), salt: t('editor.features.salt'), aalt: t('editor.features.aalt'), case: t('editor.features.case'), hist: t('editor.features.hist'), cpsp: t('editor.features.cpsp'), ccmp: t('editor.features.ccmp'), fina: t('editor.features.fina'), init: t('editor.features.init'), isol: t('editor.features.isol'), locl: t('editor.features.locl'), mark: t('editor.features.mark'), mkmk: t('editor.features.mkmk'), rlig: t('editor.features.rlig'), ornm: t('editor.features.ornm') };
const pairs = { onum: 'lnum', lnum: 'onum', tnum: 'pnum', pnum: 'tnum', smcp: 'pcap', pcap: 'smcp', c2sc: 'c2pc', c2pc: 'c2sc' };
export const decodeFeatures = settings => Object.fromEntries((settings || '').split(';').filter(Boolean).map(item => { const [tag, value] = item.split('='); return [tag, Number(value)]; }));
const encode = values => Object.keys(values).sort().map(tag => `${tag}=${values[tag]}`).join(';');
export function effectiveFeatures(inherited, own) {
  return own === '' ? '' : encode({ ...decodeFeatures(inherited), ...decodeFeatures(own) });
}
export function changeFeature(settings, tag, value) {
  const next = decodeFeatures(settings);
  if (value === 'inherit') delete next[tag];
  else {
    next[tag] = Number(value);
    if (value === '1' && pairs[tag]) next[pairs[tag]] = 0;
  }
  return Object.keys(next).length ? encode(next) : null;
}
// SDK 10.0.0-169 commonDefines.LigaturesFlags. Native flags are applied
// before explicit FontFeatures tags by the installed shaper.
export const ligatureFlags = { liga: 1, clig: 2, dlig: 8, hlig: 4 };
export function ligaturePreferences(mask, settings) {
  const tags = decodeFeatures(settings);
  return Object.fromEntries(Object.entries(ligatureFlags).map(([tag, bit]) => [tag, tags[tag] == null ? Boolean((mask ?? 0) & bit) : tags[tag] !== 0]));
}
export function changeLigature(mask, effectiveSettings, ownSettings, tag, enabled) {
  const bit = ligatureFlags[tag];
  const result = { textNative: { Ligatures: enabled ? (mask ?? 0) | bit : (mask ?? 0) & ~bit } };
  const override = decodeFeatures(effectiveSettings)[tag];
  if (override != null && (override !== 0) !== enabled) result.fontFeatures = changeFeature(ownSettings, tag, enabled ? '1' : '0');
  return result;
}
export function inheritLigatures(ownSettings) {
  const tags = decodeFeatures(ownSettings), result = { textNative: { Ligatures: null } };
  if (Object.keys(ligatureFlags).some(tag => tag in tags)) {
    for (const tag of Object.keys(ligatureFlags)) delete tags[tag];
    result.fontFeatures = Object.keys(tags).length ? encode(tags) : null;
  }
  return result;
}
export function fontQueryFace(values, slot) {
  const font = values['RFonts.' + slot], complex = slot === 'CS';
  return { family: font?.resolved || font?.name, bold: Boolean(values[complex ? 'BoldCS' : 'Bold']), italic: Boolean(values[complex ? 'ItalicCS' : 'Italic']) };
}
export function mixedFontFamilies(values) {
  return new Set(['Ascii', 'HAnsi'].map(slot => fontQueryFace(values, slot).family).filter(Boolean)).size > 1;
}
export function featureLabel(feature) {
  if (/^Stylistic Set \d+$/.test(feature.name) || feature.name === feature.tag && /^ss\d\d$/.test(feature.tag)) return t('editor.features.stylisticSet', [Number(feature.tag.slice(2))]);
  return names[feature.tag] || ((/^Character Variant \d+$/.test(feature.name) || feature.name === feature.tag) && /^cv\d\d$/.test(feature.tag) ? t('editor.features.characterVariant', [Number(feature.tag.slice(2))]) : feature.name);
}
export function featureOptions(feature, own, inherited) {
  const current = decodeFeatures(effectiveFeatures(inherited, own))[feature.tag];
  const options = current == null ? [{ value: 'fontDefault', label: t('editor.features.default'), disabled: true }] : [];
  for (const option of feature.options?.length > 1 ? feature.options : [{ value: 1, name: t('common.enabled') }]) options.push({ value: String(option.value), label: option.name });
  if (!options.some(option => option.value === '0')) options.push({ value: '0', label: t('common.disabled') });
  if (current != null && !options.some(option => option.value === String(current))) options.push({ value: String(current), label: t('editor.features.alternate', [current]) });
  return options;
}
