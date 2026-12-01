import { adhocSign, verifySignature } from './platform.mjs';
import { readFile, chmod, mkdtemp, rm, cp } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { digest, applyFiles, restoreFiles, verifyFiles } from './files.mjs';
export async function nativePayload(root,pin) {
 const desired={},originals={};
 for(const entry of pin.native.files){
  const bytes=await readFile(join(root,entry.source));
  if(digest(bytes)!==entry.sha256)throw Error('Native payload hash mismatch: '+entry.source);
  desired[entry.path]=bytes;originals[entry.path]=entry.original;
 }
 return {desired,originals};
}
export async function applyNative(app,backup,root,pin) {
 // Sign a private staging copy, never the build outputs. Every resulting byte
 // must still match the pinned, signed Stage 5 delivery before touching the app.
 await nativePayload(root,pin);
 const stage=await mkdtemp(join(tmpdir(),'onlyoffice-native-'));
 try {
  await cp(join(root,'converter'),join(stage,'converter'),{recursive:true,verbatimSymlinks:true});
  await cp(join(root,'sdkjs'),join(stage,'sdkjs'),{recursive:true,verbatimSymlinks:true});
  for(const entry of pin.native.files.filter(e=>e.executable).sort((a,b)=>b.path.split('/').length-a.path.split('/').length)) {
   const file=join(stage,entry.source);
   await adhocSign(file);
   await verifySignature(file,{deep:false});
  }
  const payload=await nativePayload(stage,pin);
  await applyFiles(app,backup,payload.originals,payload.desired);
  for(const entry of pin.native.files.filter(e=>e.executable))await chmod(join(app,entry.path),0o755);
  await verifySignature(join(app,'Contents/Resources/converter/PdfFile.framework'),{deep:false});
 }finally{await rm(stage,{recursive:true,force:true});}
}
export async function restoreNative(app,backup,pin){
 await restoreFiles(app,backup);
 for(const e of pin.native.files.filter(e=>e.executable&&e.original))await chmod(join(app,e.path),0o755);
}
export { verifyFiles as verifyNative };
