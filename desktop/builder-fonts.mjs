import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { digest } from './files.mjs';
import { atomicWrite } from '../server/files.mjs';

const run = promisify(execFile);
export const builderFontLists = ['AllFonts.js', 'font_selection.bin', 'fonts.log']
  .map(name => 'builder/sdkjs/common/' + name);

// Run once inside the install transaction, after publishing the final payload
// path and before starting any user process. Upstream cannot remap font paths.
export async function initializeBuilderFonts(payload, { execute = run } = {}) {
  const builder = join(payload, 'builder'), fonts = join(builder, 'fonts');
  const common = join(builder, 'sdkjs/common');
  // Match CheckFonts: --fonts-dir plus the implicit executable/fonts directory.
  await execute(join(builder, 'allfontsgen'), [
    '--use-system=false', '--input=' + fonts + ';' + fonts,
    '--allfonts=' + join(common, 'AllFonts.js'),
    '--selection=' + join(common, 'font_selection.bin')
  ], { cwd: builder, timeout: 120000, maxBuffer: 65536 });
  const manifest = join(payload, 'payload-hashes.json');
  const hashes = JSON.parse(await readFile(manifest, 'utf8'));
  for (const name of builderFontLists) {
    const bytes = await readFile(join(payload, name));
    if (!bytes.length) throw Error('Empty Builder font list: ' + name);
    hashes[name] = digest(bytes);
  }
  const entries = (await readFile(join(common, 'fonts.log'), 'utf8')).trim().split('\n').slice(1);
  if (!entries.length || entries.some(path => !path.startsWith(fonts + '/')))
    throw Error('Builder font list does not reference the installed fonts');
  const sorted = Object.fromEntries(Object.entries(hashes).sort(([a], [b]) => a.localeCompare(b)));
  await atomicWrite(manifest, JSON.stringify(sorted), undefined, { mode: 0o644 });
  return sorted;
}
