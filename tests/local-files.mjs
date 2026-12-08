import { statSync } from 'node:fs';

// Only pass ignored, machine-local inputs here. Tracked inputs must still fail.
export function requiresLocalFiles(...paths) {
  for (const path of paths) {
    try {
      statSync(new URL('../' + path, import.meta.url));
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
      const kind = path.startsWith('validation/sources/') ? 'local engine checkout'
        : path.startsWith('bin/') ? 'compiled native helper' : 'local test dependency';
      return `requires ${path} (${kind})`;
    }
  }
  return false;
}
