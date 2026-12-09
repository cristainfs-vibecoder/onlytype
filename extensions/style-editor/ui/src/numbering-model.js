import { t } from './shared/i18n/index.js';
// A new list is only a form draft. The document allocates its native ID on Apply.
export function defaultListLevels(kind = 'numbered') {
  return Array.from({ length: 9 }, (_, index) => ({
    listFormat: kind === 'bullet' ? 'bullet' : 'decimal',
    listText: kind === 'bullet' ? '•' : (kind === 'hierarchy' ? Array.from({ length: index + 1 }, (_, n) => '%' + (n + 1)).join('.') : '%' + (index + 1)) + '.',
    listStart: 1, listLeft: (index + 1) * 18, listHanging: 18,
    restart: index ? 'parent' : 'never', separator: 'tab', alignment: 'left',
    markerFont: 'inherit', markerSize: null, markerBold: null, markerItalic: null, markerColor: null, formatEditable: true
  }));
}

export function availableListLevel(list, styleName) {
  return Array.from({ length: 9 }, (_, index) => index).find(index => !list.bindings?.some(binding => binding.level === index && binding.name !== styleName)) ?? -1;
}

// Presentation only: the native level codec continues to receive %1 … %9.
// Escape literal opening brackets so imported text cannot become a token.
export function formatNumberingText(native) {
  return native.replace(/\\|⟨|%([1-9])/g, (match, level) => level ? '⟨' + level + '⟩' : '\\' + match);
}

export function parseNumberingText(display) {
  return display.replace(/\\([\\⟨])|⟨([1-9])⟩/g, (match, literal, level) => literal ?? '%' + level);
}

export function insertNumberingToken(display, start, end, level) {
  if (!Number.isInteger(level) || level < 1 || level > 9) throw RangeError(t('errors.invalidLevel'));
  const token = '⟨' + level + '⟩';
  const next = display.slice(0, start) + token + display.slice(end);
  return { display: next, native: parseNumberingText(next), cursor: start + token.length };
}

export function numberingKind(list, changes = []) {
  if (!list) return 'none';
  const patterns = list.nativeLevels?.map(level => level.lvlText) || list.levels?.map(level => level.listText) || [];
  for (const change of changes) if (typeof change.text === 'string') patterns[change.index] = change.text;
  return patterns.some(text => (text?.match(/%[1-9]/g) || []).length > 1) ? 'hierarchy' : 'simple';
}
