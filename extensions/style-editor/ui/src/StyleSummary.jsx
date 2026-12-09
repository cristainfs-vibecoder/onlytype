import { t } from './shared/i18n/index.js';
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
    subject = [region.mixedFonts ? t('editor.font.mixed') : region.fontFamily, region.fontSize != null ? region.fontSize + ' pt' : '', region.bold ? t('inheritance.bold') : ''].filter(Boolean).join(' ');
    detail = t('summary.area', [tableAreas.find(([id]) => id === tableArea)?.[1]]);
    if (page === 'table') {
      subject = ({0:t('editor.align.rightLower'),1:t('editor.align.leftLower'),2:t('editor.align.centered')})[region.tableAlignment];
      detail = t('summary.fitMargins', [({fixed:t('common.fixed'),content:t('editor.table.fitContent'),page:t('editor.table.fitPage')})[tableLayoutPreset(region)], ['Top','Bottom','Left','Right'].map(side => pt(region['tableMargin'+side])).join(' / ')]);
    } else if (page === 'table-text') detail = t('summary.tableText', [detail, ({0:t('editor.align.right'),1:t('editor.align.left'),2:t('editor.align.center'),3:t('editor.align.justify')})[region.paraAlignment] || t('editor.align.inherited'), region.textColor?.kind === 'auto' ? t('summary.autoLower') : region.textColor?.hex || t('summary.textInherited')]);
    else if (page === 'table-cells') detail = t('summary.tableCells', [detail, ({0:t('editor.borders.top'),1:t('editor.align.verticalCenter'),2:t('editor.borders.bottom')})[region.vAlign] || t('editor.align.verticalInherited'), tableArea === 'wholeTable' || !region.cellMargins ? t('editor.table.defaultMargins') : t('editor.table.ownMarginsLower'), !region.background || region.background.none ? t('editor.shading.noneLower') : region.background.base?.hex || t('summary.theme')]);
    else if (page === 'table-borders') { const border=region['border.Bottom']; detail = t('summary.tableBorders', [detail, tableArea === 'wholeTable' ? t('summary.sixSides') : t('summary.fourSides'), border?.type === 'single' ? pt(border.size) : border?.type === 'none' ? t('summary.noneLower') : t('summary.inheritedLower')]); }
    else if (page === 'table-rows') {
      if (rowAreas.includes(tableArea)) {
        detail = t('summary.rowHeight', [detail, region.rowHeight?.rule === 2 ? t('summary.exactHeight', [pt(region.rowHeight.value)]) : region.rowHeight?.rule === 0 ? t('summary.minHeight', [pt(region.rowHeight.value)]) : t('summary.autoFeminineLower')]);
        if (region.cantSplit) detail = t('summary.noSplit', [detail]);
        if (region.tableHeader) detail = t('summary.repeatHeader', [detail]);
      } else detail = t('summary.rowUnavailable', [detail]);
    }
  } else if (markerContext) {
    if (listKind === 'none') subject = t('editor.numbering.none');
    else detail = t('summary.listLevel', [level + 1, { simple: t('editor.numbering.simple'), hierarchy: t('editor.numbering.hierarchy') }[listKind] || t('panel.list')]);
  } else if (type === 'paragraph') {
    const multiple = paragraph['Spacing.LineRule'] === 1;
    const line = multiple ? paragraph['Spacing.Line'] : mmToPoints(paragraph['Spacing.Line'] || 0);
    detail = t('summary.paragraph', [Number((line || 0).toFixed(2)), multiple ? ' ×' : ' pt', Number(mmToPoints(paragraph['Ind.FirstLine'] || 0).toFixed(2))]);
  }
  return <section className="sd-style-summary" aria-label={t('editor.title')}>
    <h3>{t('editor.title')}</h3>
    <p>{draft.name ?? snapshot.name ?? t('editor.newStyle')}{subject ? ' · ' + subject : ''}</p>
    {detail && <p>{detail}</p>}
    <p>{t('summary.base', [base || t('editor.noBase')])}</p>
  </section>;
}
