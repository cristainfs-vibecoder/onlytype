import { t, getUILanguage } from './shared/i18n/index.js';
import { decodeFeatures } from './font-features.js';

// Audited against the 391 LCID pairs and 69 formats in analises/*-brasil-*.csv,
// 2026-10-26, SDK 10.0.0-169. Authoring choices only; native readers/codecs
// retain every imported value. No locale canonicalisation or script guessing.
const latinLCIDs = new Set([
  0x0003, 0x0005, 0x0006, 0x0007, 0x0009, 0x000a, 0x000b, 0x000c, 0x000e, 0x000f, 0x0010, 0x0013,
  0x0014, 0x0015, 0x0016, 0x0017, 0x0018, 0x001a, 0x001b, 0x001c, 0x001d, 0x001f, 0x0021, 0x0024,
  0x0025, 0x0026, 0x0027, 0x002a, 0x002d, 0x002e, 0x0032, 0x0034, 0x0035, 0x0036, 0x0038, 0x003a,
  0x003b, 0x003c, 0x0041, 0x0052, 0x0056, 0x0062, 0x0064, 0x006a, 0x006b, 0x006c, 0x006e, 0x006f,
  0x0070, 0x007a, 0x007c, 0x007e, 0x0081, 0x0082, 0x0083, 0x0084, 0x0087, 0x0088, 0x0091, 0x0403,
  0x0405, 0x0406, 0x0407, 0x0409, 0x040b, 0x040c, 0x040e, 0x040f, 0x0410, 0x0413, 0x0414, 0x0415,
  0x0416, 0x0417, 0x0418, 0x041a, 0x041b, 0x041c, 0x041d, 0x041f, 0x0421, 0x0424, 0x0425, 0x0426,
  0x0427, 0x042a, 0x042c, 0x042d, 0x0430, 0x0431, 0x0432, 0x0433, 0x0434, 0x0435, 0x0436, 0x0438,
  0x043a, 0x043b, 0x043e, 0x0441, 0x0442, 0x0443, 0x0452, 0x0456, 0x0462, 0x0464, 0x0466, 0x0467,
  0x0468, 0x0469, 0x046a, 0x046b, 0x046c, 0x046e, 0x046f, 0x0470, 0x0471, 0x0472, 0x0474, 0x0475,
  0x0477, 0x0479, 0x047a, 0x047c, 0x047e, 0x0481, 0x0482, 0x0483, 0x0484, 0x0487, 0x0488, 0x048d,
  0x0491, 0x0807, 0x0809, 0x080a, 0x080c, 0x0810, 0x0813, 0x0814, 0x0816, 0x0818, 0x081a, 0x081d,
  0x082e, 0x083b, 0x083c, 0x083e, 0x085d, 0x085f, 0x086b, 0x0c07, 0x0c09, 0x0c0a, 0x0c0c, 0x0c3b,
  0x0c6b, 0x1007, 0x1009, 0x100a, 0x100c, 0x101a, 0x103b, 0x1407, 0x1409, 0x140a, 0x140c, 0x141a,
  0x143b, 0x1809, 0x180a, 0x180c, 0x181a, 0x183b, 0x1c09, 0x1c0a, 0x1c3b, 0x2009, 0x200a, 0x200c,
  0x203b, 0x2409, 0x240a, 0x240c, 0x241a, 0x243b, 0x2809, 0x280a, 0x280c, 0x2c09, 0x2c0a, 0x2c0c,
  0x2c1a, 0x3009, 0x300a, 0x300c, 0x3409, 0x340a, 0x340c, 0x3809, 0x380a, 0x380c, 0x3c09, 0x3c0a,
  0x3c0c, 0x4009, 0x400a, 0x4409, 0x440a, 0x4809, 0x480a, 0x4c0a, 0x500a, 0x540a, 0x681a, 0x701a,
  0x703b, 0x743b, 0x7814, 0x782c, 0x783b, 0x7c14, 0x7c2e, 0x7c3b, 0x7c43, 0x7c5d, 0x7c5f, 0x7c68,
]);
const numberingFormats = new Set(["decimal", "decimalZero", "lowerLetter", "upperLetter", "lowerRoman", "upperRoman", "bullet", "none", "decimalEnclosedCircle", "decimalEnclosedCircleChinese", "decimalEnclosedFullstop", "decimalEnclosedParen", "decimalHalfWidth", "numberInDash", "cardinalText", "ordinal", "ordinalText", "customDecimalFourZero", "customDecimalThreeZero", "customDecimalTwoZero", "chicago", "hex"]);

export function languageLabel(id, catalog) {
  const tag = catalog?.[id];
  let label = tag || t('editor.language.imported', [id]);
  if (tag) try { label = new Intl.DisplayNames([getUILanguage()], { type: 'language' }).of(tag); } catch { /* Preserve legacy identifiers verbatim. */ }
  return label.charAt(0).toLocaleUpperCase(getUILanguage()) + label.slice(1);
}
export function languageOptions(catalog) {
  return Object.keys(catalog || {}).map(Number).filter(id => latinLCIDs.has(id)).map(id => ({ value: id, label: languageLabel(id, catalog) }))
    .sort((a, b) => a.value === 0x0416 ? -1 : b.value === 0x0416 ? 1 : a.label.localeCompare(b.label, getUILanguage()));
}
const formatLabels = {
  decimal: t('editor.numbering.decimalSequence'), decimalZero: t('editor.numbering.paddedDecimal'),
  decimalHalfWidth: t('editor.numbering.halfWidth'),
  lowerLetter: t('editor.numbering.lowerLetter'), upperLetter: t('editor.numbering.upperLetter'),
  lowerRoman: t('editor.numbering.lowerRoman'), upperRoman: t('editor.numbering.upperRoman'),
  bullet: t('editor.numbering.bullet'), none: t('editor.numbering.noNumber'), chicago: t('editor.numbering.chicago'), hex: t('editor.numbering.hex'),
  cardinalText: t('editor.numbering.cardinal'), ordinal: t('editor.numbering.ordinalSequence'), ordinalText: t('editor.numbering.ordinalText'),
  decimalEnclosedCircle: t('editor.numbering.circle'), decimalEnclosedFullstop: t('editor.numbering.fullStop'),
  decimalEnclosedParen: t('editor.numbering.paren'), decimalEnclosedCircleChinese: t('editor.numbering.circleVariant'),
  numberInDash: t('editor.numbering.dash'),
  customDecimalFourZero: t('editor.numbering.fiveDigits'), customDecimalThreeZero: t('editor.numbering.fourDigits'), customDecimalTwoZero: t('editor.numbering.threeDigits'),
};
export function numberingOptions(formats) {
  return formats.filter(format => numberingFormats.has(format.value)).map(format => ({ value: format.value, label: formatLabels[format.value] || format.name }));
}
// Optional sets reported by the selected face are user choices. Script-specific
// applicability and required shaping remain the native engine's responsibility.
const editableTags = new Set('liga clig dlig hlig calt kern cpsp case onum lnum pnum tnum zero frac afrc numr dnom sups subs sinf ordn smcp c2sc pcap c2pc swsh cswh salt aalt hist ornm titl unic ital lfbd rtbd opbd nalt'.split(' '));
export const editableFeature = feature => editableTags.has(feature.tag) || /^ss(?:0[1-9]|1[0-9]|20)$/.test(feature.tag);
export function inheritEditableFeatures(settings, offeredTags = [...editableTags]) {
  const result = { textNative: { Ligatures: null } };
  const resettable = new Set(['liga', 'clig', 'dlig', 'hlig', ...offeredTags]);
  const tags = decodeFeatures(settings), remaining = Object.keys(tags).filter(tag => !editableFeature({ tag }) || !resettable.has(tag));
  if (remaining.length !== Object.keys(tags).length) result.fontFeatures = remaining.length ? remaining.sort().map(tag => tag + '=' + tags[tag]).join(';') : null;
  return result;
}
