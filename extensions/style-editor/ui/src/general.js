export const styleTypes = [{ value: 'character', label: 'Caractere' }, { value: 'paragraph', label: 'Parágrafo' }, { value: 'table', label: 'Tabela' }, { value: 'numbering', label: 'Numeração' }];

export function nameError(name, catalog, id) {
  if (typeof name !== 'string' || !name.trim()) return 'Informe o nome do estilo.';
  if (name.trim().length > 128) return 'Use no máximo 128 caracteres.';
  const normalized = name.trim().normalize('NFC').toLocaleLowerCase('pt-BR');
  return catalog.some(item => item.id !== id && item.name.normalize('NFC').toLocaleLowerCase('pt-BR') === normalized) ? 'Já existe outro estilo com esse nome.' : '';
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
