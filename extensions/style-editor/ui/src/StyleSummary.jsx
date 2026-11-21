import { mmToPoints } from './paragraph-properties.js';
import { markerValues } from './numbering-draft-state.js';
import { tableAreas, tableLayoutPreset, rowAreas } from './table-properties.js';

export function StyleSummary({ snapshot, draft, type, text, marker, markerContext, level, listKind, tableArea, page }) {
  const font = markerContext ? markerValues(marker?.values || {}) : text;
  const paragraph = snapshot.nativeParagraph?.values || {};
  const base = 'base' in draft ? draft.base : snapshot.catalog.find(style => style.id === snapshot.base)?.name;
  let subject = [font?.fontFamily, font?.fontSize != null ? font.fontSize / 2 + ' pt' : null].filter(Boolean).join(' ');
  let detail;
  if (type === 'table' && (page === 'table' || page?.startsWith('table-'))) {
    const region = snapshot.nativeTable?.regions?.[tableArea]?.values || {};
    const pt = value => Number(mmToPoints(value || 0).toFixed(2)) + ' pt';
    subject = [region.mixedFonts ? 'Fontes distintas' : region.fontFamily, region.fontSize != null ? region.fontSize + ' pt' : '', region.bold ? 'negrito' : ''].filter(Boolean).join(' ');
    detail = 'Área: ' + tableAreas.find(([id]) => id === tableArea)?.[1];
    if (page === 'table') {
      subject = ({0:'à direita',1:'à esquerda',2:'centralizada'})[region.tableAlignment];
      detail = 'Ajuste: ' + ({fixed:'Fixo',content:'Ao conteúdo',page:'À página'})[tableLayoutPreset(region)] + ' · margens padrão ' + ['Top','Bottom','Left','Right'].map(side => pt(region['tableMargin'+side])).join(' / ');
    } else if (page === 'table-text') detail += ' · ' + (({0:'Direita',1:'Esquerda',2:'Centro',3:'Justificado'})[region.paraAlignment] || 'Alinhamento herdado') + ' · texto ' + (region.textColor?.kind === 'auto' ? 'automático' : region.textColor?.hex || 'herdado');
    else if (page === 'table-cells') detail += ' · ' + (({0:'Superior',1:'Centro vertical',2:'Inferior'})[region.vAlign] || 'Vertical herdado') + ' · ' + (tableArea === 'wholeTable' || !region.cellMargins ? 'margens padrão' : 'margens próprias') + ' · fundo ' + (!region.background || region.background.none ? 'sem fundo' : region.background.base?.hex || 'tema');
    else if (page === 'table-borders') { const border=region['border.Bottom']; detail += ' · ' + (tableArea === 'wholeTable' ? '6 lados' : '4 lados') + ' · borda inferior ' + (border?.type === 'single' ? pt(border.size) : border?.type === 'none' ? 'nenhuma' : 'herdada'); }
    else if (page === 'table-rows') detail += rowAreas.includes(tableArea) ? ' · altura ' + (region.rowHeight?.rule === 2 ? 'exata '+pt(region.rowHeight.value) : region.rowHeight?.rule === 0 ? 'mínima '+pt(region.rowHeight.value) : 'automática') + (region.cantSplit ? ' · não dividir' : '') + (region.tableHeader ? ' · repetir cabeçalho' : '') : ' · Opções de linha indisponíveis';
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
