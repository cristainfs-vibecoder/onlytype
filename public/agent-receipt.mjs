export function nativeReceipt(job,result,{noChange='The operation did not change the document.'}={}) {
  const error=result?.error||{code:'EXECUTION_UNKNOWN',message:'The native editor returned no confirmed result.'};
  if(job.kind==='query')return {id:job.id,...(result?.data?{result:result.data}:{error})};
  if(!result||result.execution==='unknown')return {id:job.id,execution:'unknown',error};
  if(!result.changed)return {id:job.id,execution:'rejected',error:result.error||{code:'NO_CHANGE',message:noChange}};
  return {id:job.id,execution:result.execution==='partial'?'partial':'applied',result:{changed:true,...(result.createdId?{createdId:result.createdId}:{})},...(result.error?{error:result.error}:{})};
}
