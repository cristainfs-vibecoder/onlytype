function agentStyles(c) {
  const q=c.request;
  const target=c.target();
  let scope;
  if(q.type==='style.create') {
    if(c.kind(target)!=='styles')c.fail('INVALID_TARGET','Read the style collection before creating a style.');
    if(!q.style||typeof q.style.name!=='string'||c.document.GetAllStyles().some(style=>style.GetName().normalize('NFC').toLowerCase()===q.style.name.trim().normalize('NFC').toLowerCase()))c.fail('INVALID_STYLE','The style name is missing or already exists.');
    scope={styleCreate:q.style};
  } else {
    if(!q.target.path.includes('style'))c.fail('INVALID_TARGET','Choose a style.');
    scope={styleName:target.GetName(),styleDefinition:target.ToJSON(),styleChanges:q.changes};
  }
  const prepared=writeStyle(c.api,scope);
  if(prepared.error)c.fail('INVALID_STYLE',prepared.error);
  const before=JSON.stringify(c.styles());
  // The existing writer deliberately treats an explicit API argument as UI
  // validation only. Its native mutation entry uses the global Builder API.
  const result=writeStyle(undefined,scope);
  const changed=JSON.stringify(c.styles())!==before;
  if(changed)c.mutate(()=>true);
  if(result.error)c.fail('STYLE_WRITE',result.error);
  return {...c.finish({}),...(result.id?{createdId:result.id}:{})};
}
