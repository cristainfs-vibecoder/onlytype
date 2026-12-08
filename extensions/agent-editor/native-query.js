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
    let resume=q.target?.path,ordinal=resume?from-1:-1,next=null;
    if(resume&&c.kind(c.target())!=='paragraph')c.fail('INVALID_TARGET','A continuação da busca exige um parágrafo.');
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
        if(results.length>=limit){next={from:ordinal,offset,target};return true;}
      }
      return false;
    };
    function walk(content,path,startPath) {
      const depth=path.length,start=startPath?.[depth]??0;
      for(let i=start;i<content.GetElementsCount();i++) {
        const element=content.GetElement(i),location=[...path,i],atStart=i===start?startPath:null;
        if(c.kind(element)==='paragraph'){if(visit(element,location))return true;}
        else if(c.kind(element)==='table') {
          const firstRow=atStart?.[depth+2]??0;
          for(let row=firstRow;row<element.GetRowsCount();row++) {
            const firstCol=row===firstRow?(atStart?.[depth+3]??0):0;
            for(let col=firstCol;col<element.GetColumnsCount();col++)
              if(walk(element.GetCell(row,col).GetContent(),[...location,'cell',row,col],row===firstRow&&col===firstCol?atStart:null))return true;
          }
        }
      }
      return false;
    }
    const inNote=typeof resume?.[0]==='string';
    if(inNote||!walk(c.document,[],resume))for(const kind of (resume?.[0]==='endnote'?['endnote']:['footnote','endnote'])) {
      const notes=c.noteList(kind),first=inNote&&resume?.[0]===kind?resume[1]:0;
      for(let index=first;index<notes.length;index++) {
        if(walk(notes[index],[kind,index],index===first&&resume?.[0]===kind?resume:null))break;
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
    const encoder=new TextEncoder(),bytes=value=>encoder.encode(JSON.stringify(value)).length;
    const cellLimit=8192,responseLimit=agentMaxResponse-4096;
    let used=bytes(c.finish({rows,columns,cells,next:null}))+128;
    for(let r=from;r<Math.min(rows,from+limit);r++)for(let col=r===from?q.column||0:0;col<columns;col++){
      const content=table.GetCell(r,col).GetContent(),path=[...q.target.path,'cell',r,col];
      const cell={row:r,column:col,target:c.reference(content,path),blocks:[],next:null};
      const total=content.GetElementsCount();let cellBytes=bytes(cell)+64;
      for(let i=0;i<Math.min(20,total);i++) {
        const block=c.block(content.GetElement(i),[...path,i],0,1024);
        let size=bytes(block);
        // Large hyperlink metadata can exceed the cell even with bounded text.
        // The block target still permits a dedicated read of the full metadata.
        if(!cell.blocks.length&&cellBytes+size>cellLimit&&block.links?.length) {
          block.links=[];block.linksComplete=false;size=bytes(block);
        }
        if(cellBytes+size>cellLimit) {
          if(!cell.blocks.length)c.fail('RESULT_SIZE','Os metadados da célula excedem o limite. Leia seu conteúdo separadamente.');
          cell.next={from:i,offset:0};break;
        }
        cell.blocks.push(block);cellBytes+=size+1;
        if(block.nextOffset!==null){cell.next={from:i,offset:block.nextOffset};break;}
        if(i+1<total)cell.next={from:i+1,offset:0};else cell.next=null;
      }
      const size=bytes(cell);
      if(used+size+1>responseLimit)return c.finish({rows,columns,cells,next:{from:r,column:col}});
      cells.push(cell);used+=size+1;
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
