import { t } from './shared/i18n/index.js';
export const tableAreas = [['wholeTable',t('table.area.whole')],['firstRow',t('table.area.header')],['lastRow',t('table.area.total')],['bandedRow',t('table.area.oddRows')],['bandedRowEven',t('table.area.evenRows')],['firstColumn',t('table.area.firstColumn')],['lastColumn',t('table.area.lastColumn')],['bandedColumn',t('table.area.oddColumns')],['bandedColumnEven',t('table.area.evenColumns')],['topLeftCell',t('table.area.topLeft')],['topRightCell',t('table.area.topRight')],['bottomLeftCell',t('table.area.bottomLeft')],['bottomRightCell',t('table.area.bottomRight')]];
export const rowAreas = ['wholeTable','firstRow','lastRow','bandedRow','bandedRowEven'];
export const tableSides = [['Top',t('editor.borders.top')],['Bottom',t('editor.borders.bottom')],['Left',t('editor.align.left')],['Right',t('editor.align.right')],['InsideH',t('editor.borders.insideHorizontal')],['InsideV',t('editor.borders.insideVertical')]];
export const docxOffTooltip = t('table.inheritNotSaved');
export const pageWidthTooltip = t('table.pageWidthHelp');
export function tableOffBlocked(key, inherited) {
  const value = inherited?.[key];
  if (['background','tableBackground'].includes(key)) return Boolean(value && !value.none);
  if (key === 'cellMargins') return value != null;
  if (key === 'tableHeader') return value === true;
  if (key === 'rowHeight') return Boolean(value && value.rule !== 1);
  return ['tableSpacing','rowSpacing'].includes(key) && value != null;
}
export function tableLayoutPreset(values) {
  return values.tableLayout === 0 ? 'fixed' : values.tableWidth?.type === 3 && values.tableWidth.value === 100 && values.tableLayout === 1 ? 'page' : 'content';
}
export function tableLayoutChanges(preset, own, values = own, inherited = {}) {
  const pageWidth = width => width?.type === 3 && width.value === 100;
  return preset === 'page' ? {tableWidth:{type:'percent',value:100},tableLayout:'autofit'} : preset === 'fixed' ? {tableLayout:'fixed'} : {tableLayout:'autofit', ...(pageWidth(values.tableWidth) ? {tableWidth:pageWidth(inherited.tableWidth) || !own.tableWidth ? {type:'auto',value:0} : null} : {})};
}
export function tableAreaContains(area, row, column, {rowBandSize = 1, colBandSize = 1, firstRow = true, firstColumn = false} = {}) {
  const rowBand = Math.floor((row - Number(firstRow)) / rowBandSize);
  const columnBand = Math.floor((column - Number(firstColumn)) / colBandSize);
  return area === 'wholeTable' || ({firstRow:row===0,lastRow:row===5,firstColumn:column===0,lastColumn:column===2,bandedRow:row>=Number(firstRow)&&row<5&&rowBand%2===0,bandedRowEven:row>=Number(firstRow)&&row<5&&rowBand%2!==0,bandedColumn:column>=Number(firstColumn)&&columnBand%2===0,bandedColumnEven:column>=Number(firstColumn)&&columnBand%2!==0,topLeftCell:row===0&&column===0,topRightCell:row===0&&column===2,bottomLeftCell:row===5&&column===0,bottomRightCell:row===5&&column===2})[area] === true;
}
