import { mmToPoints } from './paragraph-properties.js';
import { markerValues } from './numbering-draft-state.js';
import { tableAreas } from './TablePanel.jsx';

export function StyleSummary({ snapshot, draft, type, text, marker, markerContext, level, listKind, tableArea }) {
  const font = markerContext ? markerValues(marker?.values || {}) : text;
  const paragraph = snapshot.nativeParagraph?.values || {};
  const base = 'base' in draft ? draft.base : snapshot.catalog.find(style => style.id === snapshot.base)?.name;
  let subject = [font?.fontFamily, font?.fontSize != null ? font.fontSize / 2 + ' pt' : null].filter(Boolean).join(' ');
  let detail;
  if (type === 'table') {
    const region = snapshot.nativeTable?.regions?.[tableArea]?.values;
    subject = region?.mixedFonts ? 'Fontes distintas' : region?.fontFamily;
    detail = 'Área: ' + tableAreas.find(([id]) => id === tableArea)?.[1];
  } else if (markerContext) {
    if (listKind === 'none') subject = 'Sem numeração';
    else detail = 'Nível ' + (level + 1) + ' · ' + ({ simple: 'Simples', hierarchy: 'Hierárquica' }[listKind] || 'Lista');
  } else if (type === 'paragraph') {
    const multiple = paragraph['Spacing.LineRule'] === 1;
    const line = multiple ? paragraph['Spacing.Line'] : mmToPoints(paragraph['Spacing.Line'] || 0);
    detail = 'Entrelinha ' + Number((line || 0).toFixed(2)) + (multiple ? ' ×' : ' pt') + ' · primeira linha ' + Number(mmToPoints(paragraph['Ind.FirstLine'] || 0).toFixed(2)) + ' pt';
  }
  return <section className="sd-style-summary" aria-label="Configurações do estilo">
    <h3>Configurações do estilo</h3>
    <p>{draft.name ?? snapshot.name ?? 'Novo estilo'}{subject ? ' · ' + subject : ''}</p>
    {detail && <p>{detail}</p>}
    <p>Base: {base || 'Sem estilo base'}</p>
  </section>;
}
