function agentLinkLayout(paragraph) {
  const links=[],spans=[],chunks=[];
  let offset=0;
  const options={NewLineSeparator:'\n',TabSymbol:'\t'};
  function visit(element,index,top) {
    const start=offset,firstChunk=chunks.length,type=element?.GetClassType?.();
    if(element?.GetElementsCount&&element.GetElement) {
      for(let i=0,count=element.GetElementsCount();i<count;i++)visit(element.GetElement(i),i,false);
    } else if(type==='run'||type==='math') {
      const text=type==='run'?element.GetText(options):element.GetText();
      chunks.push(text);offset+=text.length;
    }
    if(type==='hyperlink') {
      const destination=element.GetLinkedText(),anchor=destination?null:JSON.parse(element.ToJSON()).anchor;
      links.push({start,end:offset,url:anchor?'#'+anchor:destination,text:chunks.slice(firstChunk).join(''),screenTip:element.GetScreenTipText()});
    }
    if(top)spans.push({element,index,start,end:offset,type});
  }
  for(let i=0,count=paragraph.GetElementsCount();i<count;i++)visit(paragraph.GetElement(i),i,true);
  return {spans,links,text:chunks.join('')};
}

function agentBlockLinks(paragraph,serialized,text,offset,end) {
  if(!serialized.includes('"type":"hyperlink"'))return {links:[]};
  const layout=agentLinkLayout(paragraph);
  if(layout.text!==text)return {links:[],linksComplete:false};
  return {links:layout.links.filter(link=>link.start<end&&link.end>offset)};
}

function agentLink(c,paragraph) {
  const {type,start,end,url,screenTip}=c.request;
  if(c.document.IsTrackRevisions?.())c.fail('PROTECTED_CONTENT','As operações de hiperlink exigem que o controle de alterações esteja desativado.');
  const content=c.text(paragraph),layout=agentLinkLayout(paragraph);
  if(end>content.length||[start,end].some(i=>/[\uD800-\uDBFF]/.test(content[i-1]||'')&&/[\uDC00-\uDFFF]/.test(content[i]||'')))
    c.fail('INVALID_RANGE','Escolha um intervalo válido sem dividir caracteres Unicode.');
  if(layout.text!==content)c.fail('PROTECTED_CONTENT','A estrutura do parágrafo impede localizar este intervalo com segurança.');

  const protect=()=>c.fail('PROTECTED_CONTENT','O intervalo contém objetos, campos ou conteúdo que a API pública não pode reorganizar com segurança.');
  function describe(run) {
    if(run?.GetClassType?.()!=='run')protect();
    const data=JSON.parse(run.ToJSON());
    if(data.reviewInfo||data.footnotes?.length||data.endnotes?.length||data.content.some(item=>
      typeof item!=='string'&&item.type!=='tab'&&(item.type!=='break'||item.breakType!=='textWrapping')))protect();
    return {run,data};
  }
  // Cut the serialized text runs on the same UTF-16 boundaries used by read.
  function slice({run,data},start,end) {
    let offset=0;
    const content=[];
    for(const item of data.content) {
      const next=offset+(typeof item==='string'?item.length:1);
      if(offset<end&&next>start)content.push(typeof item==='string'?item.slice(Math.max(0,start-offset),end-offset):item);
      offset=next;
    }
    return {run,data:{...data,content}};
  }
  function restoreStyle(replacement,original) {
    const properties=replacement.GetTextPr(),existing=original.GetTextPr();
    properties.SetStyle(existing.GetStyle());
    if(properties.ToJSON()!==existing.ToJSON())protect();
  }
  function restoreLink(runs,tip) {
    // FromJSON is the public counterpart of ToJSON. Use it to restore the
    // wrapper without applying the default hyperlink style or decoding %20.
    const link=c.api.FromJSON(JSON.stringify({type:'hyperlink',value:url,tooltip:tip,content:runs.map(({data})=>data)}));
    if(link?.GetLinkedText()!==url||link.GetElementsCount()!==runs.length)
      c.fail('NATIVE_REJECTED','O editor não preservou o destino ou os trechos do hiperlink.');
    runs.forEach(({run},i)=>restoreStyle(link.GetElement(i),run));
    if(agentLinkLayout(link).text!==content.slice(start,end))protect();
    return link;
  }
  function restoreRun({run,data}) {
    const replacement=c.api.FromJSON(JSON.stringify(data));
    restoreStyle(replacement,run);
    return replacement;
  }

  if(type==='link.insert') {
    const spans=layout.spans.filter(span=>span.start<end&&span.end>start);
    if(!spans.length)c.fail('INVALID_RANGE','O intervalo não contém texto.');
    if(JSON.parse(paragraph.ToJSON()).content.some(run=>run.type==='run'&&run.content?.some(item=>item.type==='fldChar'||item.type==='instrText')))protect();
    const runs=spans.map(span=>describe(span.element));
    const first=spans[0],last=spans.at(-1);
    const pieces=runs.map((run,i)=>slice(run,start-spans[i].start,end-spans[i].start)).filter(piece=>piece.data.content.length);
    const replacements=[];
    if(first.start<start)replacements.push(restoreRun(slice(runs[0],0,start-first.start)));
    replacements.push(restoreLink(pieces,screenTip));
    if(end<last.end)replacements.push(restoreRun(slice(runs.at(-1),end-last.start,last.end-last.start)));
    replacements.forEach((element,i)=>c.mutate(()=>paragraph.AddElement(element,first.index+i)));
    runs.forEach(({run})=>c.mutate(()=>run.Delete()));
  } else {
    const span=layout.spans.find(item=>item.type==='hyperlink'&&item.start===start&&item.end===end);
    if(!span)c.fail('NOT_FOUND','Use o intervalo inteiro de um hiperlink do parágrafo.');
    const link=span.element;
    if(type==='link.update'&&link.GetLinkedText()===url)return c.finish({});
    const runs=Array.from({length:link.GetElementsCount()},(_,i)=>describe(link.GetElement(i)));
    const replacements=type==='link.update'?[restoreLink(runs,link.GetScreenTipText())]:runs.map(({run})=>run.Copy());
    replacements.forEach((element,i)=>c.mutate(()=>paragraph.AddElement(element,span.index+i)));
    c.mutate(()=>paragraph.RemoveElement(span.index+replacements.length));
  }
  return c.finish({});
}
