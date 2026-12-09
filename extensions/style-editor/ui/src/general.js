import { t, getUILanguage } from './shared/i18n/index.js';
export const styleTypes = [{ value: 'character', label: t('editor.character') }, { value: 'paragraph', label: t('editor.paragraph') }, { value: 'table', label: t('editor.table') }, { value: 'numbering', label: t('editor.numbering') }];

export function nameError(name, catalog, id) {
  if (typeof name !== 'string' || !name.trim()) return t('errors.styleNameRequired');
  if (name.trim().length > 128) return t('errors.styleNameLength');
  const normalized = name.trim().normalize('NFC').toLocaleLowerCase(getUILanguage());
  return catalog.some(item => item.id !== id && item.name.normalize('NFC').toLocaleLowerCase(getUILanguage()) === normalized) ? t('errors.styleNameExists') : '';
}

export function baseChoices(snapshot) {
  return snapshot.catalog.filter(item => item.type === snapshot.type && item.id !== snapshot.id).map(item => {
    const visited = new Set([snapshot.id]);
    let current = item;
    let disabled = false;
    while (current) {
      if (visited.has(current.id)) { disabled = true; break; }
      visited.add(current.id);
      current = snapshot.catalog.find(parent => parent.id === current.base);
    }
    return { value: item.name, label: item.name, disabled };
  });
}

export function hasParagraphChanges(draft) {
  return 'next' in (draft.styleMeta || {}) || ['paragraphNative', 'paragraphShading', 'borderChanges', 'tabChanges', 'numbering', 'noIndentAfter', 'noSpacingAfter', 'alignment', 'left', 'right', 'firstLine', 'before', 'after', 'lineRule', 'lineValue', 'keepNext', 'keepLines', 'widows', 'contextual', 'breakBefore', 'outline', 'fill', 'tabs', 'borders'].some(key => key in draft);
}
