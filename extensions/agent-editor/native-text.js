function agentText(c) {
  const q=c.request,object=c.target();
  if(q.type.startsWith('link.'))return agentLink(c,c.paragraph(object));
  if(['text.replace','text.delete','text.insert'].includes(q.type)) {
    const start=q.type==='text.insert'?q.offset:q.start,end=q.type==='text.insert'?q.offset:q.end;
    const range=c.range(object,start,end),newText=q.type==='text.delete'?'':q.text;
    if(start===end&&!newText || c.text(object).slice(start,end)===newText)return c.finish({});
    // Insert at the first run, then remove only the original interval. This
    // inherits the insertion point's formatting without flattening the paragraph.
    if(newText)c.mutate(()=>range.AddText(newText,'before'));
    if(end>start) {
      const original=c.range(object,start+newText.length,end+newText.length);
      c.mutate(()=>original.Delete());
    }
    return c.finish({});
  }
  if(q.type==='paragraph.delete') {
    c.paragraph(object);if(!c.plain(object))c.fail('PROTECTED_CONTENT','Exclua explicitamente os objetos deste parágrafo antes de removê-lo.');
    c.mutate(()=>object.Delete());return c.finish({});
  }
  if(q.type==='paragraph.insert') {
    c.paragraph(object);
    const parent=object.GetParent(),index=parent.GetElementIndex(object)+(q.position==='before'?0:1);
    const paragraphs=q.paragraphs.map(item=>{
      const style=item.style?c.document.GetStyle(item.style):object.GetStyle();
      if(item.style&&!style)c.fail('NOT_FOUND','Estilo não encontrado.');
      const paragraph=c.api.CreateParagraph();paragraph.AddText(item.text);if(style)paragraph.SetStyle(style);return paragraph;
    });
    paragraphs.forEach((paragraph,i)=>c.mutate(()=>parent.AddElement(index+i,paragraph)));
    return c.finish({});
  }
  if(q.type==='style.apply') {
    const style=c.document.GetStyle(q.name);if(!style)c.fail('NOT_FOUND','Estilo não encontrado.');
    const type=style.GetType();
    if(['run','character'].includes(type)) {
      if(!Number.isInteger(q.start)||!Number.isInteger(q.end)||q.start===q.end)c.fail('INVALID_RANGE','Estilos de caractere exigem um intervalo não vazio.');
      const range=c.range(object,q.start,q.end),properties=c.api.CreateTextPr();
      properties.SetStyle(style);c.mutate(()=>range.SetTextPr(properties));return c.finish({});
    }
    if(c.kind(object)!=='paragraph'&&c.kind(object)!=='table')c.fail('INVALID_TARGET','Escolha um parágrafo ou tabela.');
    if(c.kind(object)==='table'&&type!=='table'||c.kind(object)==='paragraph'&&type!=='paragraph')c.fail('INVALID_STYLE','Tipo de estilo incompatível com o alvo.');
    c.mutate(()=>object.SetStyle(style));return c.finish({});
  }
  c.fail('UNSUPPORTED_OPERATION','Comando indisponível.');
}
