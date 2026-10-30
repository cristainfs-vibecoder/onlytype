import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {atomicWrite} from '../../server/files.mjs';
export const assets=['sdk-all.js','sdk-all.js.gz','sdk-all-min.js','sdk-all-min.js.gz','sdk-all.bin','sdk-all.cache'];
const names=['sdk-all.js','sdk-all-min.js'];
const digest=bytes=>bytes===null?null:createHash('sha256').update(bytes).digest('hex');
const hashes=set=>Object.fromEntries(assets.map(n=>[n,digest(set[n])]));
async function optionalJSON(path){try{return JSON.parse(await readFile(path,'utf8'))}catch(e){if(e.code==='ENOENT')return null;throw e}}
export async function installEngine({directory,mode,source,initialOriginals,stockHashes,readAsset,readIdentities,putAsset,removeAsset,flush,ensureIdle}){
  if(!['enable','disable','sync','verify'].includes(mode))throw Error('Unknown installation operation');
  const statePath=join(directory,'state.json'),originalPath=join(directory,'originals.json');
  let state=await optionalJSON(statePath);
  const readSet=async()=>Object.fromEntries(await Promise.all(assets.map(async n=>[n,await readAsset(n)])));
  const writeSet=async set=>{for(const n of assets)if(set[n]===null)await removeAsset(n);else await putAsset(n,set[n]);};
  const blobPath=hash=>{if(!/^[a-f0-9]{64}$/.test(hash))throw Error('Invalid backup identity');return join(directory,'blobs',hash)};
  async function putBlob(bytes){if(bytes===null)return null;const hash=digest(bytes),path=blobPath(hash);try{if(digest(await readFile(path))!==hash)throw Error('Corrupt backup payload')}catch(e){if(e.code!=='ENOENT')throw e;await atomicWrite(path,bytes)}return hash;}
  async function getBlob(hash){if(hash===null)return null;const bytes=await readFile(blobPath(hash));if(digest(bytes)!==hash)throw Error('Corrupt backup payload');return bytes;}
  const loadSet=async refs=>Object.fromEntries(await Promise.all(assets.map(async n=>[n,await getBlob(refs[n])])));
  const storeSet=async set=>Object.fromEntries(await Promise.all(assets.map(async n=>[n,await putBlob(set[n])])));
  function validateSDK(set,expected){
    for(const n of names){
      if(!Buffer.isBuffer(set[n])||digest(set[n])!==expected[n])throw Error('Unknown live SDK; no overwrite: '+n);
      let plain;try{plain=gunzipSync(set[n+'.gz'])}catch{throw Error('Unknown gzip; no overwrite: '+n)}
      // Native font/cache refresh can recompress unchanged JS. Validate the actual SDK payload.
      if(digest(plain)!==expected[n])throw Error('Unknown or mixed native gzip; no overwrite: '+n);
    }
  }
  function validateInterrupted(live,transaction){
    const actual=hashes(live);
    for(const n of assets){
      if(n==='sdk-all.cache')continue; // Derived runtime cache may be regenerated; SDK and bytecode must be recognized.
      if(actual[n]!==transaction.before[n]&&actual[n]!==transaction.after[n])throw Error('Unknown interrupted asset; no overwrite: '+n);
    }
  }
  async function recover(journal){
    validateInterrupted(await readSet(),journal.transaction);
    const previous=await loadSet(journal.transaction.before); // Validate every backup before the first write.
    await writeSet(previous);
    await flush(journal.transaction.previous);
    state={...journal.transaction.previous,current:journal.transaction.before,installing:false};
    await atomicWrite(statePath,JSON.stringify(state));
  }
  if(mode!=='verify')await ensureIdle();
  if(state?.installing){
    if(!state.transaction)throw Error('Legacy interrupted installation requires verified migration before any overwrite');
    validateInterrupted(await readSet(),state.transaction);
    if(mode==='verify')return {enabled:state.enabled,recoveryRequired:true};
    await recover(state);
    if(mode==='sync')return {enabled:state.enabled,recovered:true};
  }
  const expected=state?.enabled?state.built:stockHashes;
  if(mode==='verify'&&readIdentities){
    const actual=await readIdentities(assets.filter(n=>n!=='sdk-all.cache'));
    for(const n of names){
      if(!/^[a-f0-9]{64}$/.test(actual[n])||actual[n]!==expected[n])throw Error('Unknown live SDK; no overwrite: '+n);
      if(actual[n+'.gz']!==expected[n])throw Error('Unknown or mixed native gzip; no overwrite: '+n);
    }
    if(state?.schema===2&&actual['sdk-all.bin']!==state.current?.['sdk-all.bin'])throw Error('Unknown native bytecode; no overwrite: sdk-all.bin');
    if(state?.enabled&&actual['sdk-all.bin']!==null)throw Error('Incompatible native bytecode is still active');
    return {enabled:Boolean(state?.enabled),verified:true,SDKs:Object.fromEntries(names.map(n=>[n,actual[n]]))};
  }
  const live=await readSet();
  validateSDK(live,expected);
  if(state?.schema===2&&digest(live['sdk-all.bin'])!==state.current?.['sdk-all.bin'])throw Error('Unknown native bytecode; no overwrite: sdk-all.bin');
  if(state?.enabled&&live['sdk-all.bin']!==null)throw Error('Incompatible native bytecode is still active');
  if(mode==='verify'||mode==='sync')return {enabled:Boolean(state?.enabled),verified:true,SDKs:Object.fromEntries(names.map(n=>[n,digest(live[n])]))};
  await mkdir(join(directory,'blobs'),{recursive:true,mode:0o700});
  let original=await optionalJSON(originalPath);
  if(!original){
    if(!initialOriginals)throw Error('Verified original assets are required');
    validateSDK(initialOriginals,stockHashes);
    original={assets:await storeSet(initialOriginals)};
    await atomicWrite(originalPath,JSON.stringify(original));
  }
  const originals=await loadSet(original.assets);validateSDK(originals,stockHashes);
  if(mode==='enable'&&names.some(n=>!Buffer.isBuffer(source?.[n])))throw Error('Missing source build');
  const built=source?Object.fromEntries(names.map(n=>[n,digest(source[n])])):state?.built||{};
  const desired=mode==='enable'?{'sdk-all.js':source['sdk-all.js'],'sdk-all.js.gz':gzipSync(source['sdk-all.js']),'sdk-all-min.js':source['sdk-all-min.js'],'sdk-all-min.js.gz':gzipSync(source['sdk-all-min.js']),'sdk-all.bin':null,'sdk-all.cache':null}:originals;
  const before=await storeSet(live),after=await storeSet(desired);
  const previous={schema:2,version:'10.0.0-169',enabled:Boolean(state?.enabled),installing:false,built:state?.built||built,current:before};
  const target={schema:2,version:'10.0.0-169',enabled:mode==='enable',installing:false,built,current:after};
  const journal={...previous,installing:true,transaction:{previous,before,after,target}};
  await atomicWrite(statePath,JSON.stringify(journal));
  try{
    await writeSet(desired);await flush(target);
    await atomicWrite(statePath,JSON.stringify(target));
    return {enabled:target.enabled,installed:true};
  }catch(error){
    try{await recover(journal)}catch(rollback){throw new AggregateError([error,rollback],'Installation failed; recovery journal preserved')}
    throw error;
  }
}
