import { lstat, open, mkdir } from 'node:fs/promises';
import { constants } from 'node:fs';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { noLinks } from './platform.mjs';

export const userNoLinks = path => noLinks(path, { systemAliases: true });
export function assertSecret(secret) {
  if (typeof secret !== 'string' || !/^[a-f0-9]{64}$/.test(secret)) throw Error('Invalid desktop install secret');
  return secret;
}
async function checkedHandle(path) {
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK).catch(e => { if (e.code !== 'ENOENT') throw e; });
  if (!handle) return null;
  try {
    const meta = await handle.stat();
    if (!meta.isFile() || meta.uid !== process.getuid() || meta.nlink !== 1) throw Error('Single user-owned regular file required: ' + path);
    return { handle, meta };
  } catch (error) { await handle.close(); throw error; }
}
export async function userDirectory(path) {
  await userNoLinks(path); await mkdir(path, { recursive: true, mode: 0o700 });
  const meta = await lstat(path);
  if (!meta.isDirectory() || meta.uid !== process.getuid()) throw Error('User-owned directory required: ' + path);
}
export async function userFile(path) {
  await userNoLinks(path);
  const file = await checkedHandle(path);
  if (!file) return null;
  try { return { bytes: await file.handle.readFile(), mode: file.meta.mode & 0o777 }; }
  finally { await file.handle.close(); }
}
export async function userSecret(directory) {
  await userDirectory(directory);
  const path = resolve(directory, 'desktop-secret.json');
  let file = await userFile(path);
  if (!file) {
    const handle = await open(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    try { await handle.writeFile(JSON.stringify({ secret: randomBytes(32).toString('hex') })); }
    finally { await handle.close(); }
    file = await userFile(path);
  }
  const secret = assertSecret(JSON.parse(file.bytes).secret);
  if (file.mode !== 0o600) {
    const checked = await checkedHandle(path);
    if (!checked) throw Error('Desktop secret disappeared');
    try {
      if (assertSecret(JSON.parse(await checked.handle.readFile()).secret) !== secret) throw Error('Desktop secret changed');
      await checked.handle.chmod(0o600);
    } finally { await checked.handle.close(); }
  }
  return secret;
}
