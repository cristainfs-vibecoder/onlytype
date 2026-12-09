import { t } from './shared/i18n/index.js';
// Approved editorial navigation. These gates affect presentation, never document state.
export const stylePages = [
  { id: 'general', label: t('editor.general') },
  { id: 'font', label: t('editor.font'), group: t('editor.character') },
  { id: 'effects', label: t('editor.effects') },
  { id: 'color', label: t('editor.color') },
  { id: 'position', label: t('editor.position') },
  { id: 'language', label: t('editor.language') },
  { id: 'optical', label: t('editor.optical') },
  { id: 'case', label: t('editor.uppercase'), group: t('editor.typography') },
  { id: 'features', label: t('editor.resources') },
  { id: 'spacing', label: t('editor.spacing'), group: t('editor.paragraph') },
  { id: 'flow', label: t('editor.flow') },
  { id: 'tabs', label: t('editor.tabs') },
  { id: 'borders', label: t('editor.bordersShading') },
  { id: 'composition', label: t('editor.composition'), title: t('editor.paragraphComposition') },
  { id: 'numbering', label: t('editor.numbering') },
  { id: 'numbering-font', label: t('editor.numberingFont') },
  { id: 'table', label: t('editor.table') },
];

export const tableStylePages = [
  ...stylePages.slice(0,9),
  { id:'paragraph-category', label:t('editor.paragraph'), category:true },
  { id:'numbering', label:t('editor.numbering'), category:true },
  { id:'table', label:t('editor.structure'), title:t('editor.tableStructure'), group:t('editor.table') },
  { id:'table-text', label:t('editor.text'), title:t('editor.tableText') },
  { id:'table-cells', label:t('editor.cells'), title:t('editor.tableCells') },
  { id:'table-borders', label:t('editor.borders'), title:t('editor.tableBorders') },
  { id:'table-rows', label:t('editor.rows'), title:t('editor.tableRows') },
];
export const stylePagesFor = type => type === 'table' ? tableStylePages : stylePages;

// Optical alignment is presented in Caractere and stored on the paragraph style.
const paragraphPages = new Set(['optical', 'spacing', 'flow', 'tabs', 'borders', 'composition']);
const markerPages = new Set(['color', 'case', 'numbering-font']);

export function stylePageAllowed(id, type, { hasNumbering = true, markerFontOpen = false } = {}) {
  if (!stylePagesFor(type).some(page => page.id === id)) return false;
  if (markerFontOpen) return markerPages.has(id);
  if (id === 'general') return true;
  if (type === 'table') return !['paragraph-category','numbering','optical'].includes(id);
  if (id === 'table') return type === 'table';
  if (paragraphPages.has(id)) return type === 'paragraph';
  if (id === 'numbering' || id === 'numbering-font') return ['paragraph', 'numbering'].includes(type) && (id !== 'numbering-font' || hasNumbering);
  if (type === 'numbering') return ['color', 'case'].includes(id);
  return ['paragraph', 'character', 'table'].includes(type);
}

export function nextStylePage(current, key, type, context) {
  const enabled = stylePagesFor(type).filter(page => stylePageAllowed(page.id, type, context));
  if (!enabled.length) return current;
  if (key === 'Home') return enabled[0].id;
  if (key === 'End') return enabled.at(-1).id;
  const index = enabled.findIndex(page => page.id === current);
  const offset = ['ArrowDown', 'ArrowRight'].includes(key) ? 1 : -1;
  return enabled[(index + offset + enabled.length) % enabled.length].id;
}

export function availableStylePage(current, type, context) {
  if (stylePageAllowed(current, type, context)) return current;
  return current === 'numbering-font' && stylePageAllowed('numbering', type, context) ? 'numbering' : 'general';
}
