// SDK 10.0.0-169 ApiRange counts one position between native runs. These
// separators are not part of GetText() and must never be exposed as text offsets.
export function nativeOffsets(paragraph, start, end) {
  const invalid=()=>{throw Object.assign(Error('O intervalo não corresponde ao texto nativo.'),{code:'INVALID_RANGE'});};
  const characters=[];
  let position=0,logical=0,first=true,last=0;
  for(const run of paragraph.content||[]) {
    if(!first)position++;first=false;
    if(run.type==='endRun')continue;
    if(run.type!=='run')invalid();
    for(const item of run.content||[]) {
      let text;
      if(typeof item==='string')text=item;
      else if(item.type==='tab')text='\t';
      else if(['lineBreak','break'].includes(item.type)&&(!item.breakType||item.breakType==='line'))text='\n';
      else if(item.type==='space')text=' ';
      else invalid();
      for(const character of Array.from(text)) {
        characters.push({from:logical,to:logical+character.length,start:position,end:position+1});
        logical+=character.length;position++;last=position;
      }
    }
  }
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start||end>logical)invalid();
  const a=start===logical?last:characters.find(character=>character.from===start)?.start;
  const b=end===start?a:end===0?a:characters.find(character=>character.to===end)?.end;
  if(a===undefined||b===undefined)invalid();
  return {start:a,end:b};
}

// Text of one serialized run item, or null for a non-text item.
export function runItemText(item) {
  return typeof item==='string'?item:item.type==='tab'?'\t':item.type==='break'&&item.breakType==='textWrapping'?'\n':null;
}

// Logical offsets are UTF-16; native positions count code points within each
// run. Field instructions serialize lossily, so their run's tail is guarded.
export function textSlices(elements, start, end) {
  const fail=(code,message)=>{throw Object.assign(Error(message),{code});};
  const characters=[],barriers=[],fields=[];
  let text='';
  const append=(value,element,position,label)=>{
    for(const character of Array.from(value)) {
      characters.push({start:text.length,end:text.length+character.length,element,position,label});
      text+=character;position++;
    }
    return position;
  };
  elements.forEach((element,index)=>{
    if(!element.run) {append(element.text||'',index,0,fields.at(-1)||element.label||'um objeto do parágrafo');return;}
    const content=element.content||[],count=content.reduce((sum,item)=>sum+(typeof item==='string'?Array.from(item).length:1),0);
    const guard=element.itemCount!==undefined&&element.itemCount!==count&&!content.some(item=>item.type==='instrText')?'um campo iniciado em outro parágrafo':undefined;
    let position=0,unknown;
    for(const item of content) {
      const value=runItemText(item);
      if(value!==null) {position=append(value,index,position,guard||fields.at(-1)||unknown);continue;}
      let label=fields.at(-1)||'um objeto do parágrafo';
      if(item.type==='fldChar'&&item.fldCharType==='begin') {
        label={instr:''};fields.push(label);
      } else if(item.type==='instrText') {
        label=fields.at(-1)||{instr:''};label.instr=item.instr||'';unknown=label;
      } else if(item.type==='endnoteRef')label=`a nota de fim nº ${item.number}`;
      else if(item.type==='footnoteRef')label=`a nota de rodapé nº ${item.number}`;
      barriers.push({offset:text.length,label});position++;
      if(item.type==='fldChar'&&item.fldCharType==='end')fields.pop();
    }
  });
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start||end>text.length)
    fail('INVALID_RANGE','O intervalo está fora do texto.');
  for(const offset of [start,end])if(/[\uD800-\uDBFF]/.test(text[offset-1]||'')&&/[\uDC00-\uDFFF]/.test(text[offset]||''))
    fail('INVALID_RANGE','O intervalo divide um caractere Unicode.');
  const protect=(label,offset)=>fail('PROTECTED_CONTENT',`O intervalo ${start}–${end} atravessa ${typeof label==='object'?`o campo ${label.instr.trim()}`:label} (posição ${offset}).`);
  if(start===end) {
    const next=characters.find(character=>character.start===start),previous=characters.find(character=>character.end===start);
    const host=next&&!next.label?next:previous&&!previous.label?previous:null;
    if(host) {
      const position=host.position+(host===next?0:1);
      return {text,slices:[{element:host.element,from:position,to:position}]};
    }
    const first=elements.findIndex(element=>element.run);
    if(!text.length&&first>=0)return {text,slices:[{element:first,from:0,to:0}]};
    protect(next?.label||previous?.label||barriers[0]?.label||'um objeto do parágrafo',start);
  }
  const barrier=barriers.find(barrier=>start<barrier.offset&&barrier.offset<end);
  if(barrier)protect(barrier.label,barrier.offset);
  const slices=[];
  for(const character of characters)if(character.start>=start&&character.end<=end) {
    if(character.label)protect(character.label,character.start);
    const last=slices.at(-1);
    if(last&&last.element===character.element&&last.to===character.position)last.to++;
    else slices.push({element:character.element,from:character.position,to:character.position+1});
  }
  return {text,slices};
}
