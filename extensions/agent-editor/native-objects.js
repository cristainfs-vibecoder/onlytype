function agentObjects(c) {
  const q=c.request,object=c.target();
  const plainContent=content=>{
    for(let i=0;i<content.GetElementsCount();i++)if(!c.plain(content.GetElement(i)))c.fail('PROTECTED_CONTENT','O conteúdo contém objetos que exigem uma operação específica.');
  };
  const rectangle=table=>{
    if(c.kind(table)!=='table')c.fail('INVALID_TARGET','Escolha uma tabela.');
    const rows=table.GetRowsCount(),columns=table.GetColumnsCount();
    for(let r=0;r<rows;r++)if(table.GetRow(r).GetCellsCount()!==columns)c.fail('COMPLEX_TABLE','Tabelas com células mescladas não são editadas por esta versão.');
    if(mergedCells(JSON.parse(table.ToJSON())))c.fail('COMPLEX_TABLE','Tabelas com células mescladas não são editadas por esta versão.');
    return {rows,columns};
  };
  if(q.type==='table.create') {
    c.paragraph(object);
    if(q.values&&(q.values.length>q.rows||q.values.some(row=>row.length>q.columns)))c.fail('INVALID_ARGUMENT','Os valores excedem as dimensões da tabela.');
    const style=q.name?c.document.GetStyle(q.name):null;
    if(q.name&&style?.GetType()!=='table')c.fail('INVALID_STYLE','Escolha um estilo de tabela existente.');
    const parent=object.GetParent(),index=parent.GetElementIndex(object)+(q.position==='before'?0:1);
    const table=c.api.CreateTable(q.columns,q.rows);
    if(style)table.SetStyle(style);
    for(let row=0;row<q.rows;row++)for(let col=0;col<q.columns;col++)if(q.values?.[row]?.[col])table.GetCell(row,col).GetContent().GetElement(0).AddText(q.values[row][col]);
    c.mutate(()=>parent.AddElement(index,table));return {...c.finish({}),createdId:table.GetInternalId()};
  }
  if(q.type.startsWith('table.')) {
    const {rows,columns}=rectangle(object);
    if(q.type==='table.set_cell') {
      if(q.row>=rows||q.column>=columns)c.fail('INVALID_RANGE','Célula fora da tabela.');
      const content=object.GetCell(q.row,q.column).GetContent();plainContent(content);
      c.mutate(()=>content.SetText(q.text));return c.finish({});
    }
    if(q.type==='table.delete') {
      for(let row=0;row<rows;row++)for(let col=0;col<columns;col++)plainContent(object.GetCell(row,col).GetContent());
      c.mutate(()=>object.Delete());return c.finish({});
    }
    const row=q.type.endsWith('_row'),inserting=q.type.includes('.insert_'),count=row?rows:columns;
    if(q.index>(inserting?count:count-1))c.fail('INVALID_RANGE','Índice fora da tabela.');
    if(!inserting&&count===1)c.fail('LAST_TABLE_DIMENSION','Use table.delete para remover a última linha ou coluna.');
    const cell=object.GetCell(row?Math.min(q.index,rows-1):0,row?0:Math.min(q.index,columns-1));
    if(inserting)c.mutate(()=>object[row?'AddRows':'AddColumns'](cell,1,q.index<count));
    else {
      for(let i=0;i<(row?columns:rows);i++)plainContent(object.GetCell(row?q.index:i,row?i:q.index).GetContent());
      c.mutate(()=>object[row?'RemoveRow':'RemoveColumn'](cell));
    }
    return c.finish({});
  }
  if(q.type==='note.insert') {
    const range=c.range(object,q.offset,q.offset);
    if(!range.Select())c.fail('NATIVE_REJECTED','Não foi possível posicionar a chamada da nota.');
    const note=c.mutate(()=>c.document[q.kind==='footnote'?'AddFootnote':'AddEndnote']());
    c.mutate(()=>note.GetElement(0).AddText(' '+q.text));return c.finish({});
  }
  if(q.type==='note.delete') {
    if(!object.IsFootnote?.()&&!object.IsEndnote?.())c.fail('INVALID_TARGET','Escolha uma nota.');
    if(!object.SelectNoteReference())c.fail('NATIVE_REJECTED','A chamada da nota não está disponível.');
    const range=c.document.GetRangeBySelect();if(!range)c.fail('NATIVE_REJECTED','A chamada da nota não pôde ser selecionada.');
    c.mutate(()=>range.Delete());return c.finish({});
  }
  if(q.type==='note.update') {
    if(!object.IsFootnote?.()&&!object.IsEndnote?.())c.fail('INVALID_TARGET','Escolha uma nota.');
    const first=object.GetElement(0),data=JSON.parse(first.ToJSON());
    let count=0,marker=0,firstRun=true;
    for(const run of data.content||[]) {
      if(!['run','endRun'].includes(run.type)||run.footnotes?.length||run.endnotes?.length)c.fail('PROTECTED_CONTENT','Esta nota contém objetos que precisam ser editados separadamente.');
      if(run.type==='endRun')continue;
      if(!firstRun)count++;firstRun=false;
      for(const item of run.content||[]) {
        if(typeof item==='string')count+=Array.from(item).length;
        else if(['footnoteNum','endnoteNum'].includes(item.type)&&count===0&&marker===0){marker++;count++;}
        else if(['tab','break','lineBreak'].includes(item.type))count++;
        else c.fail('PROTECTED_CONTENT','Esta nota contém um campo ou objeto protegido.');
      }
    }
    if(marker!==1)c.fail('PROTECTED_CONTENT','O marcador automático da nota não foi identificado com segurança.');
    for(let i=1;i<object.GetElementsCount();i++)if(!c.plain(object.GetElement(i)))c.fail('PROTECTED_CONTENT','Esta nota contém objetos protegidos.');
    const range=count>1?first.GetRange(1,count):null;
    if(count>1&&!range)c.fail('NATIVE_REJECTED','O texto da nota não está disponível.');
    for(let i=object.GetElementsCount()-1;i>0;i--)c.mutate(()=>object.RemoveElement(i));
    if(range)c.mutate(()=>range.Delete());
    c.mutate(()=>first.AddText(' '+q.text));return c.finish({});
  }
  if(q.type==='comment.add') {
    const range=c.range(object,q.start,q.end);
    const comment=c.mutate(()=>range.AddComment(q.text,q.author||'Codex','onlyoffice-local-agent'));
    return {...c.finish({}),createdId:comment.GetId()};
  }
  if(q.type.startsWith('comment.')) {
    if(c.kind(object)!=='comment')c.fail('INVALID_TARGET','Escolha um comentário.');
    if(q.type==='comment.update')c.mutate(()=>object.SetText(q.text));
    else if(q.type==='comment.reply')c.mutate(()=>object.AddReply(q.text,q.author||'Codex','onlyoffice-local-agent'));
    else if(q.type==='comment.resolve')c.mutate(()=>object.SetSolved(q.resolved));
    else if(q.type==='comment.delete')c.mutate(()=>object.Delete());
    else c.fail('UNSUPPORTED_OPERATION','Comando indisponível.');
    return c.finish({});
  }
  c.fail('UNSUPPORTED_OPERATION','Comando indisponível.');
}
