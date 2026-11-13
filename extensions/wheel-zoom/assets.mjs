import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';
import { originalHash, patchDocumentHolder } from './patch.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const originalGzipHash = '130a3ec94fd6be6ed746a98d4dff93163600b529234668347b25b7bbd3e51f21';
export const wheelSourceNames = ['patch.mjs', 'assets.mjs', 'DocumentHolder.original.js.gz'];

export async function loadWheelZoomAssets(sourceHashes) {
  if (sourceHashes) {
    for (const name of wheelSourceNames)
      if (digest(await readFile(new URL(name, import.meta.url))) !== sourceHashes['../wheel-zoom/' + name])
        throw Error('Zoom controller source hash mismatch: ' + name);
  }
  const compressed = await readFile(new URL('DocumentHolder.original.js.gz', import.meta.url));
  if (digest(compressed) !== originalGzipHash) throw Error('Unknown original zoom controller gzip');
  const plain = gunzipSync(compressed);
  if (digest(plain) !== originalHash) throw Error('Unknown original zoom controller');
  const candidate = Buffer.from(patchDocumentHolder(plain.toString('utf8')));
  return {
    original: { 'DocumentHolder.js': plain, 'DocumentHolder.js.gz': compressed },
    patched: { 'DocumentHolder.js': candidate, 'DocumentHolder.js.gz': gzipSync(candidate) },
  };
}
