// Same Table constructor and style/look setters as Api.CreateTable/ApiTable
// in the pinned SDK 10.0.0-169, attached only to the auxiliary preview document.
export const tablePreviewRows = [['Item', 'Qtde.', 'Valor'], ['Serviço A', '2', '100'], ['Serviço B', '1', '80'], ['Serviço C', '3', '150'], ['Serviço D', '1', '40'], ['Total', '7', '370']];

export function createNativePreviewTable(host, document, styleId, width) {
  const word = host.AscWord;
  const table = new word.Table(document.GetDrawingDocument(), document, true, tablePreviewRows.length, 3, [width / 3, width / 3, width / 3], false);
  table.Set_TableStyle(styleId, true);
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
