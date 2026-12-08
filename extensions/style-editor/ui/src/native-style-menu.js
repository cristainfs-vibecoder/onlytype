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
  if (!view || !api) throw Error('O menu nativo de estilos não está disponível.');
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
    ...(style.type === 'paragraph' ? [action('update', view.textStyleMenuUpdate || 'Atualizar da seleção', 'onStyleMenuUpdate', !paragraph)] : []),
    reset('clearDirect', 'Remover formatação direta', false, 'A formatação direta não pode ser removida neste momento.'),
    reset('resetToStyle', 'Redefinir para o estilo', true, 'As ocorrências não podem ser redefinidas neste momento.'),
    { id: 'delete', label: view.textStyleMenuDelete || 'Excluir estilo', disabled: !excludeStyle(host, style.name, true), run: () => { if (!excludeStyle(host, style.name)) throw Error('O estilo não pode ser excluído neste momento.'); } },
    ...(defaults ? [action('restore', view.textStyleMenuRestore || 'Restaurar estilo padrão', 'onStyleMenuDelete', !api.asc_IsDefaultStyleChanged(style.name))]
      : []),
    ...(inGallery ? [defaults ? action('restoreAll', view.textStyleMenuRestoreAll || 'Restaurar todos os estilos padrão', 'onStyleMenuRestoreAll', !styles.some(item => api.asc_IsStyleDefault(item.get_Name()) && api.asc_IsDefaultStyleChanged(item.get_Name())))
      : action('deleteAll', view.textStyleMenuDeleteAll || 'Excluir todos os estilos personalizados', 'onStyleMenuDeleteAll', !styles.some(item => !api.asc_IsStyleDefault(item.get_Name())))] : [])
  ];
}
