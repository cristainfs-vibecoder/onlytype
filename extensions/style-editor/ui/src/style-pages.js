// Approved editorial navigation. These gates affect presentation, never document state.
export const stylePages = [
  { id: 'general', label: 'Geral' },
  { id: 'font', label: 'Fonte', group: 'Caractere' },
  { id: 'effects', label: 'Efeitos' },
  { id: 'color', label: 'Cor' },
  { id: 'position', label: 'Posição' },
  { id: 'language', label: 'Idioma' },
  { id: 'optical', label: 'Alinhamento óptico' },
  { id: 'case', label: 'Maiúsculas', group: 'Tipografia' },
  { id: 'features', label: 'Recursos da fonte' },
  { id: 'spacing', label: 'Espaçamento', group: 'Parágrafo' },
  { id: 'flow', label: 'Fluxo e paginação' },
  { id: 'tabs', label: 'Tabulações' },
  { id: 'borders', label: 'Bordas e fundo' },
  { id: 'composition', label: 'Composição', title: 'Composição do parágrafo' },
  { id: 'numbering', label: 'Numeração' },
  { id: 'numbering-font', label: 'Fonte da numeração' },
  { id: 'table', label: 'Tabela' },
];

export const tableStylePages = [
  ...stylePages.slice(0,9),
  { id:'paragraph-category', label:'Parágrafo', category:true },
  { id:'numbering', label:'Numeração', category:true },
  { id:'table', label:'Estrutura', title:'Tabela · Estrutura', group:'Tabela' },
  { id:'table-text', label:'Texto', title:'Tabela · Texto' },
  { id:'table-cells', label:'Células', title:'Tabela · Células' },
  { id:'table-borders', label:'Bordas', title:'Tabela · Bordas' },
  { id:'table-rows', label:'Linhas', title:'Tabela · Linhas' },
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
