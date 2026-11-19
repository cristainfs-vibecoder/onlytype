function agentQuery(c) {
  const q=c.request,from=q.from||0,limit=q.limit||20;
  if(q.type==='read') {
    const parent=q.target?c.target():c.document,path=q.target?.path||[];
    if(!parent.GetElementsCount||!parent.GetElement)c.fail('INVALID_TARGET','Escolha um conteúdo de documento ou uma célula.');
    const total=parent.GetElementsCount(),blocks=[];
    for(let i=from;i<Math.min(total,from+limit);i++)blocks.push(c.block(parent.GetElement(i),[...path,i],i===from?q.offset||0:0));
    return c.finish({epoch:c.packet.epoch,blocks,total,next:from+limit<total?from+limit:null});
  }
  if(q.type==='selection') {
    const range=c.document.GetRangeBySelect();
    if(!range)return c.finish({selection:null});
    const paragraph=range.GetParagraph(0),parent=paragraph?.GetParent();
    const index=parent?.GetElementIndex?.(paragraph);
    return c.finish({selection:{text:range.GetText().slice(0,12000),...(parent?.GetInternalId?.()===c.document.GetInternalId?.()&&index>=0?{target:c.reference(paragraph,[index])}:{} )}});
  }
  if(q.type==='search') {
    const results=[];
    let ordinal=-1,next=null;
    const visit=(element,path)=>{
      ordinal++;if(ordinal<from)return false;
      const text=c.text(element);let offset=ordinal===from?q.offset||0:0;
      let linkData,target;
      while((offset=text.indexOf(q.text,offset))!==-1) {
        if(!target) {
          const serialized=element.ToJSON();
          target=c.reference(element,path,serialized);
          linkData=agentBlockLinks(element,serialized,text,0,text.length);
        }
        const end=offset+q.text.length;
        results.push({target,start:offset,end,excerpt:text.slice(Math.max(0,offset-60),end+60),
          ...linkData,links:linkData.links.filter(link=>link.start<end&&link.end>offset)});
        offset+=Math.max(1,q.text.length);
        if(results.length>=limit){next={from:ordinal,offset};return true;}
      }
      return false;
    };
    function walk(content,path) {
      for(let i=0;i<content.GetElementsCount();i++) {
        const element=content.GetElement(i),location=[...path,i];
        if(c.kind(element)==='paragraph'){if(visit(element,location))return true;}
        else if(c.kind(element)==='table')for(let row=0;row<element.GetRowsCount();row++)for(let col=0;col<element.GetColumnsCount();col++)if(walk(element.GetCell(row,col).GetContent(),[...location,'cell',row,col]))return true;
      }
      return false;
    }
    if(!walk(c.document,[]))for(const kind of ['footnote','endnote']) {
      const notes=c.noteList(kind);
      for(let index=0;index<notes.length;index++) {
        if(walk(notes[index],[kind,index]))break;
      }
      if(next)break;
    }
    return c.finish({results,next});
  }
  if(q.type==='styles') {
    const all=c.document.GetAllStyles();
    if(q.name) {
      const style=c.document.GetStyle(q.name);if(!style)c.fail('NOT_FOUND','Estilo não encontrado.');
      return c.finish({style:{name:style.GetName(),type:style.GetType(),definition:JSON.parse(style.ToJSON()),target:c.reference(style,['style',q.name])}});
    }
    return c.finish({styles:all.slice(from,from+limit).map(style=>({name:style.GetName(),type:style.GetType(),target:c.reference(style,['style',style.GetName()])})),total:all.length,next:from+limit<all.length?from+limit:null,collection:c.reference(c.resolve(['styles']),['styles'])});
  }
  if(q.type==='comments') {
    const all=c.document.GetAllComments();
    return c.finish({comments:all.slice(from,from+limit).map(comment=>({...c.commentData(comment),target:c.reference(comment,['comment',comment.GetId()])})),total:all.length,next:from+limit<all.length?from+limit:null});
  }
  if(q.type==='notes') {
    const kinds=q.kind?[q.kind]:['footnote','endnote'];
    const all=kinds.flatMap(kind=>c.noteList(kind).map((note,index)=>({kind,index,note})));
    return c.finish({notes:all.slice(from,from+limit).map(({kind,index,note})=>({kind,index,text:c.text(note).slice(0,4096),target:c.reference(note,[kind,index]),blocks:Array.from({length:Math.min(20,note.GetElementsCount())},(_,i)=>c.block(note.GetElement(i),[kind,index,i]))})),total:all.length,next:from+limit<all.length?from+limit:null});
  }
  if(q.type==='table') {
    const table=c.target();if(c.kind(table)!=='table')c.fail('INVALID_TARGET','Escolha uma tabela.');
    const rows=table.GetRowsCount(),columns=table.GetColumnsCount(),cells=[];
    for(let r=from;r<Math.min(rows,from+limit);r++)for(let col=0;col<columns;col++){
      const content=table.GetCell(r,col).GetContent(),path=[...q.target.path,'cell',r,col];
      cells.push({row:r,column:col,target:c.reference(content,path),blocks:Array.from({length:Math.min(20,content.GetElementsCount())},(_,i)=>c.block(content.GetElement(i),[...path,i]))});
    }
    return c.finish({rows,columns,cells,next:from+limit<rows?from+limit:null});
  }
  if(q.type==='diagnostics') {
    const p=c.document.GetElement(0);
    return c.finish({methods:Object.getOwnPropertyNames(Object.getPrototypeOf(c.document)).filter(name=>/^[A-Z]/.test(name)),
      paragraphMethods:p?Object.getOwnPropertyNames(Object.getPrototypeOf(p)).filter(name=>/^[A-Z]/.test(name)):[],sample:p?.ToJSON?.(),collapsedRange:Boolean(p?.GetRange?.(0,0))});
  }
  c.fail('UNSUPPORTED_OPERATION','Consulta indisponível.');
}
