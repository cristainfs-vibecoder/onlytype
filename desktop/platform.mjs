import { lstat, realpath, readdir, mkdir, readlink } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { sha256 } from '../scripts/release-manifest.mjs';
const run = promisify(execFile);
export async function noLinks(path, { systemAliases = false } = {}) {
  for (let current = resolve(path); current !== '/'; current = dirname(current)) {
    const meta = await lstat(current).catch(e => { if (e.code !== 'ENOENT') throw e; });
    if (meta?.isSymbolicLink() && !(systemAliases && meta.uid === 0 && ['/var', '/tmp'].includes(current) && await realpath(current) === '/private' + current)) throw Error('Symlink refused: ' + current);
  }
}
export async function* walkFiles(root, { links = false } = {}, relative = '') {
  for (const entry of await readdir(join(root, relative), { withFileTypes: true })) {
    const path = join(relative, entry.name);
    if (entry.isDirectory()) yield* walkFiles(root, { links }, path);
    else if (entry.isFile()) yield path;
    else if (links && entry.isSymbolicLink()) {
      if (!(await realpath(join(root,path))).startsWith(resolve(root) + '/')) throw Error('Escaping bundle link refused: ' + path);
      yield path;
    } else throw Error('Non-regular tree entry refused: ' + path);
  }
}
export async function inventory(root) {
  const files = {}, batch = [];
  for await (const path of walkFiles(root, { links: true })) {
    if ((await lstat(join(root,path))).isSymbolicLink()) { files[path] = { link: await readlink(join(root,path)) }; continue; }
    batch.push(sha256(join(root, path)).then(hash => { files[path] = hash; }));
    if (batch.length === 4) { await Promise.all(batch); batch.length = 0; }
  }
  await Promise.all(batch);
  return Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b)));
}
export async function verifySignature(app, { deep = true } = {}) {
  await run('/usr/bin/codesign', ['--verify', ...(deep ? ['--deep'] : []), '--strict', app], { maxBuffer: 65536 });
}
export async function adhocSign(app) {
  await run('/usr/bin/codesign', ['--force', '--sign', '-', '--preserve-metadata=entitlements,flags,identifier', '--timestamp=none', app]);
}
export async function assertAppClosed(app) {
  const lines = (await run('/bin/ps', ['-axo', 'command='])).stdout.split('\n');
  if (lines.some(line => line.startsWith(join(app, 'Contents') + '/'))) throw Error('Quit ONLYOFFICE normally before changing or verifying its layer.');
}
export async function officialDmg({ dmg, mount, pin, use }) {
  await mkdir(dirname(dmg), { recursive: true });
  if (!await lstat(dmg).catch(e => { if (e.code !== 'ENOENT') throw e; }))
    await run('/usr/bin/curl', ['--fail', '--location', '--proto', '=https', '--tlsv1.2', pin.dmg.url, '--output', dmg], { timeout: 600000, maxBuffer: 65536 });
  if (await sha256(dmg) !== pin.dmg.sha256) throw Error('Official DMG SHA-256 mismatch.');
  await run('/usr/bin/hdiutil', ['attach', '-readonly', '-nobrowse', '-mountpoint', mount, dmg], { maxBuffer: 65536 });
  try { return await use(join(mount, 'ONLYOFFICE.app')); }
  finally { await run('/usr/bin/hdiutil', ['detach', mount]); }
}
