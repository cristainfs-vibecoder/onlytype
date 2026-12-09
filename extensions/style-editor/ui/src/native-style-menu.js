import { t } from './shared/i18n/index.js';
import { excludeStyle } from '../../exclude-style.mjs';
import { clearStyleDirectFormatting, countStyleOccurrences } from '../../style-occurrences.mjs';
// Reuse the installed 10.0.0-169 toolbar handlers, including native history and resets.
export function canEditStyles(host) {
  const view = host.DE?.getController('Toolbar')?.getView('Toolbar');
  return Boolean(view?.mode.canEditStyles && !view.listStyles.isDisabled());
}

const counted = (label, count) => count ? `${label} (${count})` : label;

export function styleMenuActions(host, style, { forExecution = false } = {}) {
  const view = host.DE?.getController('Toolbar')?.getView('Toolbar');
  const api = host.Asc?.editor || host.editor;
  if (!view || !api) throw Error(t('errors.styleMenuUnavailable'));
  if (!canEditStyles(host) || ['table', 'numbering'].includes(style.type)) return [];
  const defaults = api.asc_IsStyleDefault(style.name);
  const styles = host.styles.get_MergedStyles();
  const inGallery = styles.some(item => item.get_Name() === style.name);
  const paragraph = api.getSelectedElements()?.some(item => item.get_ObjectType() === host.Asc.c_oAscTypeSelectElement.Paragraph);
  const action = (id, label, handler, disabled = false) => ({ id, label, disabled, run: () => { view[handler]({ styleTitle: style.name }); } });
  const occurrences = forExecution ? undefined : countStyleOccurrences(host, style.name);
  const reset = (id, label, all, error) => ({
    id, label: counted(label, occurrences), disabled: occurrences === 0,
    run: () => {
      const result = clearStyleDirectFormatting(host, style.name, { all, emptyResult: null });
      if (result === 0) throw Error(error);
      return result;
    },
  });
  return [
    ...(style.type === 'paragraph' ? [action('update', view.textStyleMenuUpdate || t('panel.menu.update'), 'onStyleMenuUpdate', !paragraph)] : []),
    reset('clearDirect', t('panel.menu.clearDirect'), false, t('errors.clearDirect')),
    reset('resetToStyle', t('panel.menu.reset'), true, t('errors.resetOccurrences')),
    { id: 'delete', label: view.textStyleMenuDelete || t('panel.menu.delete'), disabled: !excludeStyle(host, style.name, true), run: () => { if (!excludeStyle(host, style.name)) throw Error(t('errors.deleteStyle')); } },
    ...(defaults ? [action('restore', view.textStyleMenuRestore || t('panel.menu.restore'), 'onStyleMenuDelete', !api.asc_IsDefaultStyleChanged(style.name))]
      : []),
    ...(inGallery ? [defaults ? action('restoreAll', view.textStyleMenuRestoreAll || t('panel.menu.restoreAll'), 'onStyleMenuRestoreAll', !styles.some(item => api.asc_IsStyleDefault(item.get_Name()) && api.asc_IsDefaultStyleChanged(item.get_Name())))
      : action('deleteAll', view.textStyleMenuDeleteAll || t('panel.menu.deleteAll'), 'onStyleMenuDeleteAll', !styles.some(item => !api.asc_IsStyleDefault(item.get_Name())))] : [])
  ];
}
