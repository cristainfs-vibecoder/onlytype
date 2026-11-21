import { homedir } from 'node:os';
import { layout } from '../../server/paths.mjs';
// Activation uses only the configured production or complete test instance.
// Publication, locking, idle checks, journal and rollback belong to the native
// font tuple installer; this command only selects that transaction.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { basename, dirname, resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

export function isGlyphPhaseTestRoot(root) {
  const path = resolve(root);
  return basename(path) === 'app' && basename(dirname(path)) === 'ONLYOFFICE-testes';
}
export function assertGlyphPhaseRoot(root) {
  if (!isGlyphPhaseTestRoot(root) && ![join(homedir(), 'Developer/Aplicativos/ONLYOFFICE'), '/Applications/OnlyOffice'].includes(resolve(root))) {
    throw Error('Use a instância configurada de produção ou a instância única de testes.');
  }
}
async function main() {
  const root = fileURLToPath(new URL('../../', import.meta.url));

  const mode = process.argv[2] || 'verify';
  if (!['enable', 'verify', 'restore'].includes(mode)) throw Error('Use enable, verify or restore [snapshot.json]');
  const directory = join(layout.dataRoot, 'glyph-phase');
  const snapshot = join(directory, 'baseline.json');
  if (mode === 'enable') {
    const bytes = await readFile(join(layout.dataRoot, 'font-features/state.json'));
    const state = JSON.parse(bytes);
    if (!state.ready || !state.enabled || state.installing) throw Error('A verified font baseline is required');
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(snapshot, bytes, { flag: 'wx', mode: 0o600 }).catch(error => { if (error.code !== 'EEXIST') throw error; });
  }
  const args = [join(root, 'extensions/font-features/install.mjs'), mode];
  if (mode === 'restore') args.push(resolve(process.argv[3] || snapshot));
  const { stdout } = await promisify(execFile)(process.execPath, args, { timeout: 60000, maxBuffer: 65536 });
  const result = JSON.parse(stdout);
  if (mode === 'verify') {
    const state = JSON.parse(await readFile(join(layout.dataRoot, 'font-features/state.json')));
    const manifest = JSON.parse(await readFile(new URL('manifest.json', import.meta.url)));
    result.glyphPhaseEnabled = state.current?.['fonts.js'] === manifest.phaseLoader;
  }
  console.log(JSON.stringify(result));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
