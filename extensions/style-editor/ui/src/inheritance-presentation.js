import { t, getUILanguage } from './shared/i18n/index.js';
import { inheritanceChoice } from './inheritance-controls.js';

export function inheritancePresentation(type, panel) {
  return panel === 'numbering' ? 'legacy' : ['paragraph', 'character'].includes(type) ? type : 'legacy';
}
export function originControlLabel(source, presentation) {
  if (presentation === 'marker') return t('inheritance.text');
  if (presentation === 'level') return t('inheritance.levelDefault');
  return source?.kind === 'paragraph' ? t('inheritance.paragraph') : inheritanceChoice(source);
}
export const inheritanceLabel = property => (['character', 'marker', 'level'].includes(property?.presentation) ? originControlLabel(property?.inheritedSource, property?.presentation) : inheritanceChoice(property?.inheritedSource)) + (property?.scopeLabel ? ' · ' + property.scopeLabel : '');
const measureFormatter = new Intl.NumberFormat(getUILanguage(), { maximumFractionDigits: 3 });
export const formatMeasure = (value, unit) => value == null || !Number.isFinite(value) ? null : measureFormatter.format(value) + (unit ? ' ' + unit : '');
export function originValueLabel(property, value, unit, menu = false) {
  const origin = inheritanceLabel(property), measure = formatMeasure(value, unit);
  if (!measure) return origin;
  return menu ? origin + ' (' + measure + ')' : origin + ' · ' + measure;
}
export function characterDefinitionSummary(own = {}) {
  const labels = { 'RFonts.Ascii': t('inheritance.family'), 'RFonts.HAnsi': t('inheritance.family'), 'RFonts.EastAsia': t('inheritance.family'), 'RFonts.CS': t('inheritance.family'), FontSize: t('inheritance.size'), Bold: t('inheritance.bold'), Italic: t('inheritance.italic'), Underline: t('inheritance.underline'), Strikeout: t('inheritance.strike'), DStrikeout: t('inheritance.doubleStrike'), Caps: t('inheritance.caps'), SmallCaps: t('inheritance.smallCaps'), VertAlign: t('inheritance.position'), Spacing: t('inheritance.spacing'), Position: t('inheritance.offset'), Color: t('inheritance.color'), Unifill: t('inheritance.color'), HighLight: t('inheritance.highlight'), Shd: t('inheritance.shading'), 'Lang.Val': t('inheritance.language'), 'Lang.EastAsia': t('inheritance.language'), 'Lang.Bidi': t('inheritance.language'), FontFeatures: t('inheritance.features'), Ligatures: t('inheritance.ligatures') };
  const defined = [...new Set(Object.entries(labels).filter(([key]) => own[key] !== undefined && own[key] !== null).map(([, label]) => label))];
  return defined.length ? t('inheritance.definedProperties', [defined.join(', ')]) : t('inheritance.followSource');
}
