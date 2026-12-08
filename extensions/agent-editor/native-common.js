function agentContext(api, packet) {
  const fail=(code,message)=>{throw Object.assign(Error(message),{code});};
  if (!packet || packet.deadline < Date.now()) fail('EXPIRED','O pedido expirou antes da execução.');
  const document=api.GetDocument(), request=packet.request;
  let changed=false;
  const kind=object=>object?.GetClassType?.();
  const noteList=type=>{
    const method=type==='footnote' ? 'GetFootnotesFirstParagraphs':'GetEndNotesFirstParagraphs';
    if(typeof document[method]!=='function')fail('UNSUPPORTED_OPERATION','Notas indisponíveis nesta versão.');
    return document[method]().map(paragraph=>paragraph.GetParent());
  };
  const commentData=comment=>({id:comment.GetId(),text:comment.GetText(),author:comment.GetAuthorName(),quote:comment.GetQuoteText(),resolved:comment.IsSolved(),replies:Array.from({length:comment.GetRepliesCount()},(_,i)=>{const reply=comment.GetReply(i);return {text:reply.GetText(),author:reply.GetAuthorName()};})});
  const styles=()=>document.GetAllStyles().map(style=>({name:style.GetName(),type:style.GetType(),definition:style.ToJSON()}));
  const resolve=path=>{
    let object=document;
    for(let i=0;i<path.length;i++) {
      const part=path[i];
      if(part==='footnote'||part==='endnote')object=noteList(part)[path[++i]];
      else if(part==='cell')object=object.GetCell(path[++i],path[++i])?.GetContent();
      else if(part==='style')object=document.GetStyle(path[++i]);
      else if(part==='styles')object={GetClassType:()=> 'styles',ToJSON:()=>JSON.stringify(styles())};
      else if(part==='comment')object=document.GetCommentById(path[++i]);
      else if(Number.isInteger(part))object=object?.GetElement?.(part);
      else fail('INVALID_TARGET','Localização de alvo inválida.');
      if(!object)fail('STALE_TARGET','O alvo não está mais nesta localização. Leia novamente.');
    }
    return object;
  };
  const snapshot=object=>kind(object)==='comment' ? JSON.stringify(commentData(object)) : object.ToJSON?.() ?? JSON.stringify(object.GetText?.() || '');
  const signature=(object,path,serialized=snapshot(object))=>fingerprint(JSON.stringify([path,object.GetInternalId?.() ?? object.GetId?.() ?? '',serialized,object.GetStyle?.()?.ToJSON?.() ?? '']));
  const reference=(object,path,serialized)=>({epoch:packet.epoch,path,fingerprint:signature(object,path,serialized),...(object.GetInternalId ? {nativeId:object.GetInternalId()}: {})});
  const target=()=>{
    const target=request.target;
    if(!target || target.epoch!==packet.epoch)fail('STALE_TARGET','Leia o alvo novamente nesta sessão.');
    const object=resolve(target.path);
    if(target.nativeId && target.nativeId!==object.GetInternalId?.() || signature(object,target.path)!==target.fingerprint)fail('STALE_TARGET','O conteúdo ou a formatação do alvo mudou. Leia novamente.');
    return object;
  };
  const text=object=>{
    const value=object.GetText?.({ParaSeparator:'',NewLineSeparator:'\n',Numbering:false}) ?? object.GetRange?.()?.GetText?.({Numbering:false}) ?? '';
    if(kind(object)!=='paragraph')return value;
    return object.GetParentTableCell?.()?value.replace(/(?:\r\n|\t)$/,''):value.replace(/\r\n$/,'');
  };
  const plain=(object,serialized)=>{
    let value;try{value=JSON.parse(serialized??object.ToJSON());}catch{return false;}
    const visit=node=>{
      if(node===null||typeof node!=='object')return true;
      if(Array.isArray(node))return node.every(visit);
      if(node.type && !['paragraph','run','endRun','text','tab','break','lineBreak','space'].includes(node.type))return false;
      if(node.footnotes?.length||node.endnotes?.length)return false;
      return (!node.content || visit(node.content));
    };
    return kind(object)==='paragraph' && visit(value);
  };
  const paragraph=object=>{if(kind(object)!=='paragraph')fail('INVALID_TARGET','Escolha um parágrafo.');return object;};
  const range=(object,start,end)=>{
    paragraph(object);
    if(!plain(object))fail('PROTECTED_CONTENT','Este parágrafo contém campos, notas ou objetos. A edição simples não os remove implicitamente.');
    const content=text(object);
    if(start<0||end<start||end>content.length)fail('INVALID_RANGE','O intervalo está fora do texto.');
    for(const offset of [start,end])if(offset>0 && /[\uD800-\uDBFF]/.test(content[offset-1]) && /[\uDC00-\uDFFF]/.test(content[offset]||''))fail('INVALID_RANGE','O intervalo divide um caractere Unicode.');
    const native=nativeOffsets(JSON.parse(object.ToJSON()),start,end);
    const value=object.GetRange(native.start,native.end);
    if(!value)fail('INVALID_RANGE','O editor não disponibilizou este intervalo.');
    return value;
  };
  const textRange=(object,start,end)=>{
    paragraph(object);
    const logical=element=>{
      if(element?.GetElementsCount&&element.GetElement) {
        let value='';
        for(let i=0,count=element.GetElementsCount();i<count;i++)value+=logical(element.GetElement(i));
        return value;
      }
      return text(element);
    };
    // Standalone run JSON omits fields spanning runs; paragraph JSON retains
    // their markers. Its top-level runs follow the public elements' run order.
    const unmapped=()=>fail('PROTECTED_CONTENT','A estrutura do parágrafo impede localizar este intervalo com segurança.');
    let runs;
    try{runs=JSON.parse(object.ToJSON()).content.filter(element=>element.type==='run');}catch{unmapped();}
    const elements=[];
    let runIndex=0;
    for(let i=0,count=object.GetElementsCount();i<count;i++) {
      const element=object.GetElement(i),type=kind(element);
      if(type==='run') {
        const run=runs[runIndex++];
        elements.push({run:true,content:run?.content,itemCount:element.Run?.Content?.length});continue;
      }
      const label={hyperlink:'um hiperlink',inlineLvlSdt:'um controle de conteúdo',math:'uma equação'}[type]||'um objeto do parágrafo';
      elements.push({run:false,text:logical(element),label});
    }
    const content=elements.map(element=>element.run?(element.content||[]).map(item=>runItemText(item)??'').join(''):element.text).join('');
    if(runIndex!==runs.length||content!==text(object))unmapped();
    return textSlices(elements,start,end);
  };
  const mutate=fn=>{
    let value;
    try{value=fn();}catch(error){if(!changed)error.uncertain=true;throw error;}
    if(value===false||value===null)fail('NATIVE_REJECTED','O editor recusou a alteração.');
    changed=true;return value;
  };
  const block=(object,path,offset=0,length=4096)=>{
    const content=text(object),isParagraph=kind(object)==='paragraph',serialized=isParagraph?snapshot(object):undefined;
    let end=Math.min(content.length,offset+length);
    if(end>offset&&/[\uD800-\uDBFF]/.test(content[end-1])&&/[\uDC00-\uDFFF]/.test(content[end]||''))end--;
    return {kind:kind(object),text:content.slice(offset,end),offset,totalLength:content.length,nextOffset:content.length>end ? end:null,
      ...(object.GetStyle ? {style:object.GetStyle()?.GetName?.()}:{}),target:reference(object,path,serialized),
      ...(kind(object)==='table'?{rows:object.GetRowsCount(),columns:object.GetColumnsCount()}:{}),
      ...(isParagraph?{protected:!plain(object,serialized),...agentBlockLinks(object,serialized,content,offset,end)}:{})};
  };
  return {api,packet,request,document,fail,kind,noteList,commentData,styles,resolve,reference,target,text,plain,paragraph,range,textRange,mutate,block,
    finish:data=>({execution:'applied',changed,data}),error:error=>({execution:changed?'partial':error.uncertain?'unknown':'rejected',changed,error:{code:error.code||'NATIVE_ERROR',message:String(error.message||error).slice(0,1000)}})};
}

function agentRun(handler) {
  let context;
  try { context=agentContext(Api,Asc.scope.agentRequest);return handler(context); }
  catch(error) {return context ? context.error(error):{execution:'rejected',changed:false,error:{code:error.code||'NATIVE_ERROR',message:String(error.message||error)}};}
}
