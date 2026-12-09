import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve, isAbsolute } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');

export async function sha256(path) {
  const hash = createHash('sha256');
  for await (const bytes of createReadStream(path)) hash.update(bytes);
  return hash.digest('hex');
}
function accepted(path) {
  if (!path || isAbsolute(path) || path.split('/').some(p => !p || p === '..' || p.startsWith('.')) ||
      /^(data|validation|tests|docs|dist)\//.test(path) || /\.(docx|dotx|xlsx|pptx|log|pem|key)$/i.test(path)) {
    throw Error('Private or invalid payload path');
  }
}
async function checkedFile(root, path) {
  accepted(path);
  let current = resolve(root);
  for (const part of path.split('/')) {
    current = join(current, part);
    const info = await lstat(current).catch(e => { if (e.code === 'ENOENT') throw Error('Missing asset: ' + path); throw e; });
    if (info.isSymbolicLink()) throw Error('Private/linked payload refused: ' + path);
  }
  const info = await lstat(current);
  if (!info.isFile()) throw Error('Not a regular payload file: ' + path);
  if (/\.(mjs|js|json|html|css|txt|command)$/.test(path) && info.size < 32 * 1024 * 1024) {
    const text = await readFile(current, 'utf8');
    if (/(?:^|\n)\s*(?:JWT_SECRET|PASSWORD|API_KEY)=[^\s$]+|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(text)) throw Error('Private content in payload: ' + path);
  }
  return info;
}
export async function createReleaseManifest({ productionRoot, outputDirectory, files, baseCommit, architecture = process.arch, releaseVersion = '2026.11.4', build = '2026110404' }) {
  if (architecture !== 'arm64') throw Error('Unsupported architecture');
  if (!baseCommit) baseCommit = (await promisify(execFile)('git', ['-C', productionRoot, 'rev-parse', 'HEAD'])).stdout.trim();
  const entries = [];
  for (const path of files) {
    const info = await checkedFile(productionRoot, path);
    entries.push({ path, size: info.size, mode: info.mode & 0o777, sha256: await sha256(join(productionRoot, path)) });
  }
  const manifest = { schemaVersion: 1, releaseVersion, build, architecture, baseCommit, engineVersion: '10.0.0-169', files: entries };
  if (outputDirectory) { await mkdir(outputDirectory, { recursive: true }); await writeFile(join(outputDirectory, 'production-manifest.json'), JSON.stringify(manifest, null, 2) + '\n'); }
  return manifest;
}
export async function verifyReleaseManifest(manifest, artifactRoot) {
  if (manifest.architecture !== 'arm64' || manifest.schemaVersion !== 1) throw Error('Unsupported manifest architecture/schema');
  if (!Array.isArray(manifest.files) || !manifest.files.length || new Set(manifest.files.map(f => f.path)).size !== manifest.files.length) throw Error('Invalid manifest entries');
  for (const file of manifest.files) {
    const info = await checkedFile(artifactRoot, file.path);
    if (info.size !== file.size || await sha256(join(artifactRoot, file.path)) !== file.sha256) throw Error('Divergent asset: ' + file.path);
  }
  return true;
}
