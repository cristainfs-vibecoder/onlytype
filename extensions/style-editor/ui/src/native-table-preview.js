import { t } from './shared/i18n/index.js';
// Same Table constructor and style/look setters as Api.CreateTable/ApiTable
// in the pinned SDK 10.0.0-169, attached only to the auxiliary preview document.
export const tablePreviewRows = [[t('preview.item'), t('editor.quantity'), t('editor.value')], [t('preview.serviceA'), '2', '100'], [t('preview.serviceB'), '1', '80'], [t('preview.serviceC'), '3', '150'], [t('preview.serviceD'), '1', '40'], [t('editor.total'), '7', '370']];

export function createNativePreviewTable(host, document, styleId, width) {
  const word = host.AscWord;
  const table = new word.Table(document.GetDrawingDocument(), document, true, tablePreviewRows.length, 3, [width / 3, width / 3, width / 3], false);
  table.Set_TableStyle(styleId);
  table.Set_TableLook(new host.AscCommon.CTableLook(true, true, true, true, true, true));
  document.Internal_Content_Add(0, table, false);
  const paragraphs = [];
  tablePreviewRows.forEach((row, rowIndex) => row.forEach((text, columnIndex) => {
    const paragraph = table.Content[rowIndex].Content[columnIndex].Content.Content[0];
    const run = new word.ParaRun(paragraph, false);
    paragraph.Add_ToContent(0, run);
    run.AddText(text);
    paragraphs.push(paragraph);
  }));
  document.Internal_Content_Add(1, new word.Paragraph(document, false), false);
  return paragraphs;
}

// Coordinates come from the native layout, matching TableDraw's cell background route.
export function nativeTablePreviewCells(table) {
  const cells = [], page = table?.Pages?.[0];
  if (!page) return cells;
  table.Content.forEach((row, rowIndex) => {
    const info = table.RowsInfo?.[rowIndex], top = info?.Y?.[0], height = info?.H?.[0];
    if (!Number.isFinite(top) || !Number.isFinite(height)) return;
    row.Content.forEach((cell, columnIndex) => {
      const metrics = row.Get_CellInfo(columnIndex);
      const left = page.X + metrics.X_cell_start, right = page.X + metrics.X_cell_end;
      if (Number.isFinite(left) && Number.isFinite(right)) cells.push({ row:rowIndex, column:columnIndex, left, top, width:right-left, height });
    });
  });
  return cells;
}

// Match TableCell.Internal_Compile_Pr, including its own first-column check.
export function nativeTablePreviewBands(table) {
  const properties = table.Get_CompiledPr(false).TablePr, look = table.Get_TableLook();
  const style = table.Get_Styles()?.Get(table.Get_TableStyle());
  const first = style?.TableFirstCol;
  const firstColumn = look.IsFirstCol() && style?.Get_Type() === 3 && first && ['TableCellPr','ParaPr','TextPr'].some(key => !first[key].Is_Empty());
  return {rowBandSize:properties.TableStyleRowBandSize, colBandSize:properties.TableStyleColBandSize, firstRow:look.IsFirstRow(), firstColumn:Boolean(firstColumn)};
}
