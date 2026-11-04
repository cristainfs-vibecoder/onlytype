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
