import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { digest, applyFiles } from './files.mjs';
import { applyNative } from './native-layer.mjs';
export async function composeLayer({ app, pin, sdk, originalRead, payload }) {
  if (payload) {
    const entries = JSON.parse(await readFile(join(payload, 'web-manifest.json'))), desired = {}, originals = {};
    for (const [name, entry] of Object.entries(entries)) {
      const bytes = entry.sha256 === null ? null : await readFile(join(payload, 'web', name));
      if ((bytes === null ? null : digest(bytes)) !== entry.sha256) throw Error('Layer payload hash mismatch: ' + name);
      desired[name] = bytes; originals[name] = entry.original;
    }
    return { desired, originals };
  }
  const { webLayer } = await import('./web-layer.mjs');
  const desired = await webLayer(app, pin, originalRead);
  for (const [name, hash] of Object.entries(pin.desktopSdk)) {
    const bytes = await readFile(join(sdk, name));
    if (digest(bytes) !== hash) throw Error('Unknown desktop SDK output: ' + name);
    desired['Contents/Resources/editors/sdkjs/word/' + name] = bytes;
  }
  return { desired, originals: Object.fromEntries(Object.keys(desired).map(name => [name, pin.originals[name] ?? null])) };
}
export async function applyLayer({ app, backup, nativeBackup, nativeRoot, pin, layer, upgrade = false }) {
  await applyFiles(app, backup, layer.originals, layer.desired, { upgrade });
  await applyNative(app, nativeBackup, nativeRoot, pin);
}
