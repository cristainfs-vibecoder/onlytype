import { inheritanceChoice } from './inheritance-controls.js';

export function inheritancePresentation(type, panel) {
  return panel === 'numbering' ? 'legacy' : ['paragraph', 'character'].includes(type) ? type : 'legacy';
}
export function originControlLabel(source, presentation) {
  if (presentation === 'marker') return 'Do texto';
  if (presentation === 'level') return 'Padrão do nível';
  return source?.kind === 'paragraph' ? 'Do parágrafo' : inheritanceChoice(source);
}
export function characterDefinitionSummary(own = {}) {
  const labels = { 'RFonts.Ascii': 'família', 'RFonts.HAnsi': 'família', 'RFonts.EastAsia': 'família', 'RFonts.CS': 'família', FontSize: 'tamanho', Bold: 'negrito', Italic: 'itálico', Underline: 'sublinhado', Strikeout: 'tachado', DStrikeout: 'tachado duplo', Caps: 'maiúsculas', SmallCaps: 'versaletes', VertAlign: 'posição', Spacing: 'espaçamento', Position: 'deslocamento', Color: 'cor', Unifill: 'cor', HighLight: 'realce', Shd: 'fundo', 'Lang.Val': 'idioma', 'Lang.EastAsia': 'idioma', 'Lang.Bidi': 'idioma', FontFeatures: 'recursos da fonte', Ligatures: 'ligaturas' };
  const defined = [...new Set(Object.entries(labels).filter(([key]) => own[key] !== undefined && own[key] !== null).map(([, label]) => label))];
  return defined.length ? 'Define: ' + defined.join(', ') : 'Acompanha a origem';
}
