import { createReadStream } from 'node:fs';
import { lstat, readlink } from 'node:fs/promises';
import { homedir, userInfo } from 'node:os';
import { join } from 'node:path';
import { walkFiles } from '../../../desktop/platform.mjs';

export async function assertPortablePayload(roots, { home = homedir(), username = userInfo().username } = {}) {
  const paths = [...new Set([home, '/Users/' + username])].filter(Boolean);
  const needles = paths.flatMap(path => {
    const wide = Buffer.from(path, 'utf16le');
    return [Buffer.from(path), wide, Buffer.from(wide).swap16()];
  });
  const overlap = Math.max(...needles.map(bytes => bytes.length)) - 1;
  for (const root of roots) {
    for await (const name of walkFiles(root, { links: true })) {
      const path = join(root, name);
      const check = bytes => {
        if (needles.some(needle => bytes.includes(needle))) throw Error('Build-machine path in package: ' + path);
      };
      check(Buffer.from(name));
      if ((await lstat(path)).isSymbolicLink()) {
        check(Buffer.from(await readlink(path)));
        continue; // Internal targets are visited as regular entries by walkFiles.
      }
      let tail = Buffer.alloc(0);
      for await (const chunk of createReadStream(path)) {
        const bytes = Buffer.concat([tail, chunk]);
        check(bytes);
        tail = bytes.subarray(Math.max(0, bytes.length - overlap));
      }
    }
  }
}
