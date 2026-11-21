export const tableAreas = [['wholeTable','Tabela inteira'],['firstRow','Linha de cabeçalho'],['lastRow','Linha de total'],['bandedRow','Faixas de linhas ímpares'],['bandedRowEven','Faixas de linhas pares'],['firstColumn','Primeira coluna'],['lastColumn','Última coluna'],['bandedColumn','Faixas de colunas ímpares'],['bandedColumnEven','Faixas de colunas pares'],['topLeftCell','Canto superior esquerdo'],['topRightCell','Canto superior direito'],['bottomLeftCell','Canto inferior esquerdo'],['bottomRightCell','Canto inferior direito']];
export const rowAreas = ['wholeTable','firstRow','lastRow','bandedRow','bandedRowEven'];
export const tableSides = [['Top','Superior'],['Bottom','Inferior'],['Left','Esquerda'],['Right','Direita'],['InsideH','Internas horizontais'],['InsideV','Internas verticais']];
export const docxOffTooltip = 'Não é preservado ao salvar em DOCX; restaure a herança no estilo base.';
export const pageWidthTooltip = 'Ao salvar o estilo, remove a largura direta das tabelas que o seguem, salvo estilos derivados com largura própria. Usa a área de texto disponível; recuos e larguras mínimas podem limitar o ajuste.';
export function tableOffBlocked(key, inherited) {
  const value = inherited?.[key];
  if (['background','tableBackground'].includes(key)) return Boolean(value && !value.none);
  if (key === 'tableHeader') return value === true;
  if (key === 'rowHeight') return Boolean(value && value.rule !== 1);
  return ['tableSpacing','rowSpacing'].includes(key) && value != null;
}
export function tableLayoutPreset(values) {
  return values.tableLayout === 0 ? 'fixed' : values.tableWidth?.type === 3 && values.tableWidth.value === 100 && values.tableLayout === 1 ? 'page' : 'content';
}
export function tableLayoutChanges(preset, own) {
  return preset === 'page' ? {tableWidth:{type:'percent',value:100},tableLayout:'autofit'} : preset === 'fixed' ? {tableLayout:'fixed'} : {tableLayout:'autofit', ...(own.tableWidth?.type === 3 && own.tableWidth.value === 100 ? {tableWidth:null} : {})};
}
export function tableAreaContains(area, row, column) {
  return area === 'wholeTable' || ({firstRow:row===0,lastRow:row===5,firstColumn:column===0,lastColumn:column===2,bandedRow:row>0&&row<5&&row%2===1,bandedRowEven:row>0&&row<5&&row%2===0,bandedColumn:column%2===0,bandedColumnEven:column%2===1,topLeftCell:row===0&&column===0,topRightCell:row===0&&column===2,bottomLeftCell:row===5&&column===0,bottomRightCell:row===5&&column===2})[area] === true;
}
