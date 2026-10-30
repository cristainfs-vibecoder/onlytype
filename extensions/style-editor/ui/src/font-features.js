const names = { liga: 'Ligaturas comuns', clig: 'Ligaturas contextuais', dlig: 'Ligaturas discricionárias', hlig: 'Ligaturas históricas', calt: 'Alternativas contextuais', kern: 'Ajuste entre pares', onum: 'Números antigos', lnum: 'Números alinhados', pnum: 'Números proporcionais', tnum: 'Números tabulares', zero: 'Zero cortado', frac: 'Frações', numr: 'Numeradores', dnom: 'Denominadores', smcp: 'Versaletes', c2sc: 'Maiúsculas em versaletes', pcap: 'Capitais pequenas', c2pc: 'Maiúsculas em capitais pequenas', sups: 'Sobrescritos', subs: 'Subscritos', sinf: 'Inferiores científicos', ordn: 'Ordinais', swsh: 'Letras ornamentais', cswh: 'Ornamentos contextuais', salt: 'Alternativas estilísticas', aalt: 'Glifos alternativos', case: 'Pontuação para maiúsculas', hist: 'Formas históricas', cpsp: 'Espaçamento de maiúsculas', ccmp: 'Composição de glifos', fina: 'Formas finais', init: 'Formas iniciais', isol: 'Formas isoladas', locl: 'Formas localizadas', mark: 'Posicionamento de marcas', mkmk: 'Posicionamento entre marcas', rlig: 'Ligaturas obrigatórias', ornm: 'Ornamentos' };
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
  if (/^Stylistic Set \d+$/.test(feature.name) || feature.name === feature.tag && /^ss\d\d$/.test(feature.tag)) return `Conjunto estilístico ${Number(feature.tag.slice(2))}`;
  return names[feature.tag] || ((/^Character Variant \d+$/.test(feature.name) || feature.name === feature.tag) && /^cv\d\d$/.test(feature.tag) ? `Alternativa de caractere ${Number(feature.tag.slice(2))}` : feature.name);
}
export function featureOptions(feature, own, inherited) {
  const current = decodeFeatures(effectiveFeatures(inherited, own))[feature.tag];
  const options = current == null ? [{ value: 'fontDefault', label: 'Padrão da fonte', disabled: true }] : [];
  for (const option of feature.options?.length > 1 ? feature.options : [{ value: 1, name: 'Ativado' }]) options.push({ value: String(option.value), label: option.name });
  if (!options.some(option => option.value === '0')) options.push({ value: '0', label: 'Desativado' });
  if (current != null && !options.some(option => option.value === String(current))) options.push({ value: String(current), label: `Alternativa ${current}` });
  return options;
}

export function featureToggleValue(feature, current) {
  const binary = (feature.options || []).every(option => option.value === 0 || option.value === 1);
  return binary && (current === 0 || current === 1) ? current === 1 : undefined;
}
