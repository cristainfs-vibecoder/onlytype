import { buildSdk, sdkPatches, sdkCompanions, isDesktopPatch } from '../extensions/font-features/build-sdk.mjs';
import { desktopPaths } from './paths.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { digest } from './files.mjs';

const run = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const pin = JSON.parse(await readFile(new URL('./manifest.json', import.meta.url)));
if (!process.argv[2]) throw Error('Pass an explicit deployment root');
const base = desktopPaths({ root: process.argv[2] }).build;
const sdk = join(base, 'sdkjs-desktop');
await mkdir(base, { recursive: true });
await readFile(join(sdk, '.git/HEAD'));
if ((await run('git', ['-C', sdk, 'rev-parse', 'HEAD'])).stdout.trim() !== pin.sdkCommit) throw Error('Unknown SDK commit');
if ((await run('git', ['-C', sdk, 'status', '--porcelain'])).stdout.trim()) throw Error('SDK checkout must be clean; preserve any work before retrying');
const sources = {};
for (const name of sdkPatches) {
  const path = join(root, 'extensions', name);
  sources[name] = digest(await readFile(path));
  if (isDesktopPatch(name)) continue;
  await run('git', ['-C', sdk, 'apply', '--check', path]);
  await run('git', ['-C', sdk, 'apply', path]);
  await run('git', ['-C', sdk, 'apply', '--reverse', '--check', path]);
}
for (const name of sdkCompanions) sources[name] = digest(await readFile(join(root, 'extensions', name)));
const outputs = {};
for (const flavor of ['desktop', 'server']) {
  const output = join(base, `sdk-${flavor}-output`);
  outputs[flavor] = await buildSdk({sdk, output, desktop: flavor === 'desktop'});
}
const recorded = JSON.parse(await readFile(join(root, 'extensions/font-features/assets/manifest.json'))).sdk;
const report = { sdkCommit: pin.sdkCommit, sources, outputs, serverMatchesMain: Object.entries(recorded).every(([name, hash]) => outputs.server.hashes[name] === hash), recorded };
await writeFile(join(base, 'sdk-reproducibility.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
