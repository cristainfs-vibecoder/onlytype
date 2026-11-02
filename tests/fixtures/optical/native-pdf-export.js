(async()=>{
 const api=Asc.editor;if(api.isLongAction())throw Error('Editor busy before PDF export');
 const started=performance.now();
 let onUrl,onError,timer;
 const result=await new Promise((resolve,reject)=>{
  timer=setTimeout(()=>reject(Error('PDF export timeout')),60000);
  onUrl=url=>resolve({url});onError=code=>reject(Error('Native PDF error '+code));
  api.asc_registerCallback('asc_onDownloadUrl',onUrl);api.asc_registerCallback('asc_onError',onError);
  // options.callback reports completion of UPLOAD (a save key), not the
  // converted-file URL. Keep the SDK's normal asynchronous result callback.
  api.asc_DownloadAs(new Asc.asc_CDownloadOptions(Asc.c_oAscFileType.PDF,true));
 }).finally(()=>{clearTimeout(timer);api.asc_unregisterCallback('asc_onDownloadUrl',onUrl);api.asc_unregisterCallback('asc_onError',onError);});
 const url=new URL(result.url,location.href);if(url.origin!==location.origin||!url.pathname.startsWith('/cache/files/'))throw Error('Unexpected PDF origin');
 const response=await fetch(url);if(!response.ok)throw Error('PDF cache response '+response.status);const blob=await response.blob();
 const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});
 return {base64,bytes:blob.size,ms:performance.now()-started,route:'asc_DownloadAs(PDF) -> ToRendererPart -> native server PDF conversion'};
})()
