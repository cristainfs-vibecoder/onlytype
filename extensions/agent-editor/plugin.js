(function () {
  'use strict';
  let options, disposed=false;
  const replies=new Map();
  const capabilities=['read','selection','search','styles','comments','notes','table','diagnostics','text.replace','text.insert','text.delete','link.insert','link.update','link.delete','paragraph.insert','paragraph.delete','style.apply','style.create','style.update','table.create','table.set_cell','table.insert_row','table.insert_column','table.delete_row','table.delete_column','table.delete','note.insert','note.update','note.delete','comment.add','comment.update','comment.reply','comment.resolve','comment.delete'];
  const send=(type,value)=>window.top.postMessage({type,nonce:options.nonce,epoch:options.epoch,...value},options.hostOrigin);
  const method=(name,args)=>new Promise(resolve=>Asc.plugin.executeMethod(name,args,resolve));
  const execute=async job=>{
    Asc.scope.agentRequest={epoch:options.epoch,deadline:job.deadline,request:job.request};
    const type=job.request.type;
    const command=['style.create','style.update'].includes(type)?window.agentNativeStyle:
      job.kind==='query'?window.agentNativeQuery:/^(table|note|comment)\./.test(type)?window.agentNativeObjects:window.agentNativeText;
    const mutating=job.kind==='command';
    if(mutating)await method('StartAction',['GroupActions']);
    try {
      return await new Promise(resolve=>Asc.plugin.callCommand(command,false,mutating,result=>{
        try{if(typeof result==='string')result=JSON.parse(result);}catch{result=null;}
        resolve(result?.onlyoffice_id_error_message || !result ? {execution:'rejected',changed:false,error:{code:'NATIVE_ERROR',message:result?.onlyoffice_id_error_message||'The editor did not return a result.'}}:result);
      }));
    } finally {if(mutating)await method('EndAction',['GroupActions']);}
  };
  const receive=event=>{
    const job=event.data;
    if(disposed||!options||event.source!==window.top||event.origin!==options.hostOrigin||job?.type!=='oo-agent-request'||job.nonce!==options.nonce||job.epoch!==options.epoch)return;
    if(!job.request||!capabilities.includes(job.request.type)||job.deadline<Date.now()){
      send('oo-agent-result',{id:job.id,result:{execution:'rejected',changed:false,error:{code:'EXPIRED',message:'The request expired or is unsupported.'}}});return;
    }
    let operation=job.kind==='command'?replies.get(job.id):null;
    if(!operation){operation=execute(job);if(job.kind==='command'){replies.set(job.id,operation);if(replies.size>256)replies.delete(replies.keys().next().value);}}
    operation.then(result=>{if(!disposed)send('oo-agent-result',{id:job.id,result});}).catch(error=>{if(!disposed)send('oo-agent-result',{id:job.id,result:{execution:'rejected',changed:false,error:{code:'PLUGIN_ERROR',message:error.message}}});});
  };
  Asc.plugin.init=function(){
    const raw=Asc.plugin.info?.options;
    options=raw?.['asc.{B0630658-4F4E-4DAA-B424-2926DD310A70}']||raw;
    if(!options?.nonce||!options?.hostOrigin||!options?.epoch)return;
    window.addEventListener('message',receive);
    send('oo-agent-ready',{capabilities});
  };
  window.addEventListener('pagehide',()=>{disposed=true;window.removeEventListener('message',receive);replies.clear();},{once:true});
})();
