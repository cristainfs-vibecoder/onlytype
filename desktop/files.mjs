import { atomicWrite } from '../server/files.mjs';
import { noLinks } from './platform.mjs';
import { AsyncLocalStorage } from 'node:async_hooks';
const rollbackScope = new AsyncLocalStorage();
import { digest } from '../scripts/release-manifest.mjs';
export { digest } from '../scripts/release-manifest.mjs';
import { readFile, writeFile, mkdir, lstat, rm, rmdir, readdir, mkdtemp, copyFile, chmod } from 'node:fs/promises';
import { resolve, join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { constants } from 'node:fs';

export async function optional(path) {
  try { return await readFile(path); } catch (error) { if (error.code !== 'ENOENT') throw error; return null; }
}
const hash = bytes => bytes === null ? null : digest(bytes);
async function safePath(root, relative) {
  if (!relative || relative.startsWith('/') || relative.split('/').some(p => !p || p === '..' || p === '.')) throw Error('Invalid layer path: ' + relative);
  const path = resolve(root, relative);
  await noLinks(path, { systemAliases: true });
  return path;
}
async function put(path, bytes) {
  if (bytes === null) { await rm(path, { force: true }); return; }
  await mkdir(dirname(path), { recursive: true });
  await atomicWrite(path, bytes, undefined, { mode: 0o644 });
}
async function stateAt(backup) {
  const bytes = await optional(join(backup, 'pending.json')) || await optional(join(backup, 'state.json'));
  return bytes ? JSON.parse(bytes) : null;
}
async function check(root, files, accepted) {
  for (const [name, entry] of Object.entries(files)) {
    const actual = hash(await optional(await safePath(root, name)));
    if (!accepted(entry).includes(actual)) throw Error('Unknown file: ' + name);
  }
}
// Only our exact atomic-write names; never follow symlinked directories.
export async function cleanLayerTemps(root, paths) {
  const cleaned = rollbackScope.getStore()?.cleaned || new Set();
  for (const parent of new Set(paths.map(name => dirname(name)))) {
    const key = resolve(root, parent);
    if (cleaned.has(key)) continue;
    cleaned.add(key);
    const directory = parent === '.' ? root : await safePath(root, parent);
    for (const entry of await readdir(directory, { withFileTypes: true }).catch(e => { if (e.code !== 'ENOENT') throw e; return []; })) {
      if (entry.isFile() && /\.[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.tmp$/.test(entry.name)) await rm(join(directory, entry.name));
    }
  }
}
export async function withLayerRollback(root,backups,paths,action) {
  if (rollbackScope.getStore()?.root === root) return action();
  const stage=await mkdtemp(join(tmpdir(),'onlyoffice-layer-rollback-')),saved=[];
  try {
    const targets=[...new Set([...paths.map(name=>resolve(root,name)),...backups.flatMap(b=>['state.json','pending.json'].map(n=>join(b,n)))])];
    const absent=[];for(const backup of backups)if(!await optional(join(backup,'state.json'))&&!await optional(join(backup,'pending.json')))absent.push(backup);
    for(const path of targets){
      const meta=await lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e;});
      if(meta&&!meta.isFile())throw Error('Rollback requires regular file: '+path);
      const copy=join(stage,String(saved.length));
      if(meta)await copyFile(path,copy,constants.COPYFILE_FICLONE);
      saved.push({path,copy,mode:meta?.mode});
    }
    try { return await rollbackScope.run({ root, cleaned: new Set() }, action); }
    catch(error){
      for(const {path,copy,mode}of saved){await put(path,mode===undefined?null:await readFile(copy));if(mode!==undefined)await chmod(path,mode);}
      for(const backup of absent)await rm(backup,{recursive:true,force:true});
      throw error;
    }
  } finally { await rm(stage,{recursive:true,force:true}); }
}
// An upgrade may add paths, but cannot drop a path or change its original.
function sameOriginals(previous, files) {
  return Object.keys(previous).every(name => files[name]?.original === previous[name].original);
}
export async function applyFiles(root, backup, originals, desired, { upgrade = false, write = put } = {}) {
  await cleanLayerTemps(root, Object.keys(desired));
  if (Object.keys(originals).sort().join('\n') !== Object.keys(desired).sort().join('\n')) throw Error('Manifest and payload paths differ');
  const files = Object.fromEntries(Object.entries(desired).map(([name, bytes]) => [name, { original: originals[name], patched: hash(bytes) }]));
  const previous = await stateAt(backup);
  if (previous && (previous.root !== resolve(root) || (JSON.stringify(previous.files) !== JSON.stringify(files) && !(upgrade && sameOriginals(previous.files, files))))) throw Error('Backup belongs to another layer or target');
  await check(root, previous?.files || files, e => previous ? [e.original, e.previousPatched, e.patched] : [e.original]);
  if (previous) await check(root, Object.fromEntries(Object.entries(files).filter(([name]) => !previous.files[name])), e => [e.original]);
  for(const name of Object.keys(files))await safePath(root,name);
  return withLayerRollback(root,[backup],Object.keys(files),async()=>{
    // Back up and validate all originals before publishing the write journal.
    for (const [name, entry] of Object.entries(files)) {
      if (entry.original === null) continue;
      const saved = await safePath(join(backup, 'originals'), name);
      if (!previous?.files[name] && !await optional(saved)) {
        await mkdir(dirname(saved), { recursive: true });
        await writeFile(saved, await readFile(await safePath(root, name)), { flag: 'wx' });
      }
      if (digest(await readFile(saved)) !== entry.original) throw Error('Invalid backup: ' + name);
    }
    await mkdir(backup,{recursive:true});
    const state={root:resolve(root),files};
    const pending={...state,files:{}};
    for(const [name,e]of Object.entries(files))pending.files[name]={...e,previousPatched:hash(await optional(await safePath(root,name)))};
    await put(join(backup,'pending.json'),JSON.stringify(pending,null,2));
    for(const [name,bytes]of Object.entries(desired))await write(await safePath(root,name),bytes);
    await verifyFiles(root,backup);
    await put(join(backup,'state.json'),JSON.stringify(state,null,2));
    await rm(join(backup,'pending.json'));
  });
}
export async function verifyFiles(root, backup) {
  const state = await stateAt(backup);
  if (!state || state.root !== resolve(root)) throw Error('Missing layer journal for target');
  await check(root, state.files, e => [e.patched]);
  for (const [name, entry] of Object.entries(state.files)) {
    if (entry.original !== null && digest(await readFile(await safePath(join(backup, 'originals'), name))) !== entry.original) throw Error('Invalid backup: ' + name);
  }
}
export async function restoreFiles(root, backup) {
  const state = await stateAt(backup);
  if (!state || state.root !== resolve(root)) throw Error('Missing layer journal for target');
  await check(root, state.files, e => [e.original, e.previousPatched, e.patched]);
  const originals = {};
  for (const [name, entry] of Object.entries(state.files)) {
    originals[name] = entry.original === null ? null : await readFile(await safePath(join(backup, 'originals'), name));
    if (hash(originals[name]) !== entry.original) throw Error('Invalid backup: ' + name);
  }
  for (const [name, bytes] of Object.entries(originals)) await put(await safePath(root, name), bytes);
  for (const [name, bytes] of Object.entries(originals)) {
    if (bytes !== null) continue;
    let path = dirname(join(resolve(root), name));
    while (path !== resolve(root)) {
      try { await rmdir(path); } catch (error) { if (['ENOTEMPTY', 'ENOENT'].includes(error.code)) break; throw error; }
      path = dirname(path);
    }
  }
  await check(root, state.files, e => [e.original]);
}
