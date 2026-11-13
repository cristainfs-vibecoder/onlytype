import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { atomicWrite } from '../../server/files.mjs';

export const digest = bytes => bytes === null ? null : createHash('sha256').update(bytes).digest('hex');
async function json(path) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

// One transaction covers the SDK, native converter and its revision metadata.
// Blobs retain exact rollback bytes; gzip identity uses the uncompressed payload.
export async function installFontFeatures({ directory, names, derived = [], mode, source, revision, baseline, baselineAdditions = {}, baselineAssets = {},
  readAsset, readIdentities, putAsset, flush, ensureIdle, snapshotPath }) {
  if (!['enable', 'disable', 'verify', 'sync', 'restore'].includes(mode)) throw Error('Unknown font installation operation');
  const path = join(directory, 'state.json');
  let state = await json(path);
  if (!state && ['verify', 'sync', 'disable'].includes(mode)) return { enabled: false, verified: true };
  const readSet = async () => Object.fromEntries(await Promise.all(names.map(async n => [n, await readAsset(n)])));
  const blobPath = hash => {
    if (!/^[a-f0-9]{64}$/.test(hash)) throw Error('Invalid backup identity');
    return join(directory, 'blobs', hash);
  };
  async function get(hash) {
    if (hash === null) return null;
    const bytes = await readFile(blobPath(hash));
    if (digest(bytes) !== hash) throw Error('Corrupt font backup');
    return bytes;
  }
  async function loadReference(refs,n) {
    if (Object.hasOwn(refs,n)) return get(refs[n]);
    // Older tuples may omit only an explicitly pinned added asset. Never
    // adopt arbitrary installed bytes as an original or weaken other fields.
    const hash=baselineAdditions[n];
    if (!/^[a-f0-9]{64}$/.test(hash || '')) throw Error('Missing tuple asset: '+n);
    if (Object.hasOwn(baselineAssets, n)) {
      // A shipped original can resolve an old snapshot even after the live
      // file was replaced, or when the original gzip stream was regenerated.
      const bytes = baselineAssets[n];
      if (digest(bytes) !== hash) throw Error('Unknown extension baseline asset: '+n);
      return bytes;
    }
    try { return await get(hash); }
    catch (error) {
      if (error.code!=='ENOENT') throw error;
      const bytes=await readAsset(n);
      if (digest(bytes)!==hash) throw Error('Unknown extension baseline asset: '+n);
      if (mode!=='verify') await atomicWrite(blobPath(hash),bytes);
      return bytes;
    }
  }
  const load = async refs => Object.fromEntries(await Promise.all(names.map(async n => [n, await loadReference(refs,n)])));
  async function store(set) {
    const refs = {};
    for (const n of names) {
      const bytes = set[n];
      if (bytes !== null && !Buffer.isBuffer(bytes)) throw Error('Missing tuple asset: ' + n);
      refs[n] = digest(bytes);
      if (bytes === null) continue;
      try { await get(refs[n]); }
      catch (error) { if (error.code !== 'ENOENT') throw error; await atomicWrite(blobPath(refs[n]), bytes); }
    }
    return refs;
  }
  const identity = (n, bytes) => digest(n.endsWith('.gz') && bytes !== null ? gunzipSync(bytes) : bytes);
  function validate(live, accepted) {
    for (const n of names) {
      if (derived.includes(n)) continue;
      const hash = identity(n, live[n]);
      if (!accepted.some(set => identity(n, set[n]) === hash)) throw Error('Unknown font tuple asset; no overwrite: ' + n);
    }
  }
  async function publish(set) { for (const n of names) await putAsset(n, set[n]); }
  async function recover(journal) {
    const before = await load(journal.transaction.before), after = await load(journal.transaction.after);
    validate(await readSet(), [before, after]);
    await publish(before);
    await flush(journal.transaction.previous);
    state = journal.transaction.previous;
    await atomicWrite(path, JSON.stringify(state));
  }
  if (mode !== 'verify') await ensureIdle();
  if (state?.installing) {
    if (!state.transaction) throw Error('Unknown interrupted font installation');
    const before = await load(state.transaction.before), after = await load(state.transaction.after);
    validate(await readSet(), [before, after]);
    if (mode === 'verify') return { enabled: false, recoveryRequired: true };
    await recover(state);
    if (mode === 'sync') return { enabled: state.enabled, recovered: true };
  }
  if (mode === 'verify' && readIdentities) {
    const expected = await load(state.current); // Retain validation of every rollback blob.
    const checked = names.filter(n => !derived.includes(n));
    const actual = await readIdentities(checked);
    for (const n of checked) {
      if (actual[n] !== identity(n, expected[n])) throw Error('Unknown font tuple asset; no overwrite: ' + n);
    }
    return { enabled: Boolean(state.enabled), verified: true, revision: state.revision };
  }
  const live = await readSet();
  validate(live, [state ? await load(state.current) : baseline]);
  if (mode === 'verify' || mode === 'sync') return { enabled: Boolean(state?.enabled), verified: true, revision: state?.revision };
  await mkdir(join(directory, 'blobs'), { recursive: true, mode: 0o700 });
  const before = await store(live);
  let originals = await json(join(directory, 'originals.json'));
  if (!originals) {
    originals = { assets: before };
    await atomicWrite(join(directory, 'originals.json'), JSON.stringify(originals));
  }
  const originalSet = await load(originals.assets); // Check every rollback blob before mutation.
  let desired = mode === 'enable' ? source : originalSet;
  if (mode === 'restore') {
    const saved = typeof snapshotPath === 'string' ? await json(snapshotPath) : null;
    if (!saved || saved.version !== '10.0.0-169' || !saved.enabled || !saved.ready || saved.installing ||
      !/^[a-f0-9]{64}$/.test(saved.revision) || !saved.current ||
      Object.keys(saved.current).some(n => !names.includes(n)) ||
      names.some(n => !Object.hasOwn(saved.current,n) && !Object.hasOwn(baselineAdditions,n)))
      throw Error('Invalid font revision snapshot');
    desired = await load(saved.current);
    revision = saved.revision;
  }
  const after = await store(desired);
  const previous = state || { enabled: false, ready: false, version: '10.0.0-169', current: before, installing: false };
  const target = { enabled: mode !== 'disable', ready: mode !== 'disable', version: '10.0.0-169', revision,
    current: after, installing: false };
  const journal = { ...previous, ready: false, installing: true, transaction: { before, after, previous, target } };
  await atomicWrite(path, JSON.stringify(journal));
  try {
    await publish(desired);
    await flush(target);
    validate(await readSet(), [desired]);
    await atomicWrite(path, JSON.stringify(target));
    return { enabled: target.enabled, installed: true, revision };
  } catch (error) {
    try { await recover(journal); }
    catch (rollback) { throw new AggregateError([error, rollback], 'Font installation failed; recovery journal preserved'); }
    throw error;
  }
}
