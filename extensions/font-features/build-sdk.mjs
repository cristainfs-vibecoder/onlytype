import { waitForDesktopShaper } from './desktop-runtime.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir, copyFile, mkdtemp, rm } from 'node:fs/promises';
import { constants } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { digest } from '../../scripts/release-manifest.mjs';
import { pathToFileURL } from 'node:url';
import { buildOptions } from './build-options.mjs';
import { sdkPatches, sdkCompanions, isDesktopPatch } from './sdk-patches.mjs';
export { sdkPatches, sdkCompanions, isDesktopPatch } from './sdk-patches.mjs';
import { wheelSourceNames } from '../wheel-zoom/assets.mjs';

const run = promisify(execFile);
const root = fileURLToPath(new URL('../../', import.meta.url));
export async function buildSdk({ sdk, output, desktop = false }) {
const { transform, version: esbuildVersion } = await import(process.env.ONLYOFFICE_ESBUILD ? pathToFileURL(process.env.ONLYOFFICE_ESBUILD).href : '../style-editor/ui/node_modules/esbuild/lib/main.js');
if (esbuildVersion !== '0.25.12') throw Error('Expected esbuild 0.25.12');
const upstream = (await run('git', ['-C', sdk, 'rev-parse', 'HEAD'])).stdout.trim();
if (upstream !== '3679e0375a758d7dc59d31337a45461be3525ed8') throw new Error('SDK source revision is not recognized');
// Replay every maintained patch in reverse order in a disposable copy. This
// checks overlapping hunks without modifying the source checkout.
const patchCheck = await mkdtemp(join(tmpdir(), 'onlyoffice-sdk-check-'));
try {
  for (const name of sdkPatches.filter(name => !isDesktopPatch(name))) {
    const patch = await readFile(join(root, 'extensions', name), 'utf8');
    for (const [, path] of patch.matchAll(/^\+\+\+ b\/(.+)$/gm)) {
      await mkdir(dirname(join(patchCheck, path)), { recursive: true });
      await copyFile(join(sdk, path), join(patchCheck, path));
    }
  }
  for (const name of sdkPatches.filter(name => !isDesktopPatch(name)).reverse())
    await run('git', ['apply', '--reverse', join(root, 'extensions', name)], { cwd: patchCheck });
} finally { await rm(patchCheck, { recursive: true, force: true }); }
if (await readFile(join(root, 'extensions/contextual-indent/spacing.js'), 'utf8') !== await readFile(join(sdk, 'word/Editor/ContextualParagraphSpacing.js'), 'utf8')) throw Error('Contextual spacing source differs from its maintained patch');
if (/GlyphPhaseExperiment|FT_Phase_Translate/.test(await readFile(join(sdk, 'common/libfont/file.js'), 'utf8'))) throw Error('Remove the glyph-phase patch from the SDK source before building');
const composerSource = await readFile(join(root, 'extensions/paragraph-composer/engine.js'));
const lastLineSource = await readFile(join(root, 'extensions/paragraph-composer/last-line.js'));
await writeFile(join(sdk, 'word/Editor/ParagraphComposer.js'), Buffer.concat([composerSource, lastLineSource]));
const opticalSource = await readFile(join(root, 'extensions/paragraph-composer/optical.js'));
await writeFile(join(sdk, 'word/Editor/ParagraphOptical.js'), opticalSource);
await copyFile(join(root, 'extensions/font-features/assets/shaper.js'), join(sdk, 'common/libfont/engine/opentype.js'));
const desktopPatches = desktop ? sdkPatches.filter(isDesktopPatch) : [];
for (const name of desktopPatches) await run('git', ['-C', sdk, 'apply', '--check', join(root, 'extensions', name)]);
const applied = [];
try {
for (const name of desktopPatches) { await run('git', ['-C', sdk, 'apply', join(root, 'extensions', name)]); applied.push(name); }
await run('python3', ['build/build.py', '--product', 'word', ...(desktop ? ['--desktop'] : [])], {
  cwd: sdk, env: { ...process.env, PRODUCT_VERSION: '10.0.0', BUILD_NUMBER: '169' }, maxBuffer: 65536,
});
await mkdir(output, { recursive: true });
const hashes = {};
for (const name of ['sdk-all.js', 'sdk-all-min.js']) {
  const target = join(output, name);
  const source = await readFile(join(sdk, 'deploy/sdkjs/word', name), 'utf8');
  const runtime = desktop && name === 'sdk-all.js' ? source + `\n;if(!window.NATIVE_EDITOR_ENJINE)(${waitForDesktopShaper.toString()})(window.Asc.editor,window.AscFonts);\n` : source;
  const result = await transform(runtime, { minify: true, target: 'es2015', legalComments: 'eof' });
  await writeFile(target, result.code);
  hashes[name] = digest(result.code);
}
const report = { version: '10.0.0-169', upstream, desktop, esbuildVersion, hashes };
await writeFile(join(output, 'sdk-build.json'), JSON.stringify(report, null, 2));
return report;
} finally {
  for (const name of applied.reverse()) await run('git', ['-C', sdk, 'apply', '--reverse', join(root, 'extensions', name)]);
}
}

async function main() {
const options = buildOptions(process.argv.slice(2), root);
if (process.argv.length === 2) {
  const backup = join(root, 'validation/opentype/baseline-sdk');
  await mkdir(backup, { recursive: true });
  for (const name of ['sdk-all.js', 'sdk-all-min.js']) await copyFile(join(options.output, name), join(backup, name), constants.COPYFILE_EXCL).catch(error => { if (error.code !== 'EEXIST') throw error; });
}
const { hashes, upstream } = await buildSdk(options);
if (process.argv.length > 2) { console.log(JSON.stringify({desktop: options.desktop, hashes})); return; }
const wheelSources = wheelSourceNames.map(name => '../wheel-zoom/' + name);
await writeFile(join(root, 'validation/opentype/sdk-build.json'), JSON.stringify({ version: '10.0.0-169', upstream, hashes }, null, 2));
// Reuse the verified native build when only the SDK changes. Its bytes and source
// provenance must still match; rebuilding codecs is unrelated to this API fix.
const manifestPath = join(root, 'extensions/font-features/assets/manifest.json');
const previousManifest = await readFile(manifestPath, 'utf8').then(JSON.parse).catch(error => { if (error.code !== 'ENOENT') throw error; return null; });
if (previousManifest) {
  for (const [name, expected] of Object.entries(previousManifest.hashes)) {
    if (digest(await readFile(join(root, 'extensions/font-features/assets', name))) !== expected) throw Error('Native build changed: ' + name);
  }
  for (const [name, expected] of Object.entries(previousManifest.sourceHashes)) {
    if (['../vertical-scroll/sdkjs.patch', '../viewport-render/sdkjs.patch', '../viewport-render/glyph-canvas-sdkjs.patch'].includes(name)) continue; // SDK-only sources verified above.
    if (wheelSources.includes(name)) continue; // Web controller rebuilt on installation.
    if (name === '../grid/sdkjs.patch' || name === '../hyphenation/sdkjs.patch' || name === '../contextual-indent/spacing.patch' || name === '../style-editor/sdkjs.patch' || name === '../contextual-indent/inheritance.patch' || name === '../notes/sdkjs.patch' || name === 'numbering.patch' || name.startsWith('../paragraph-composer/')) continue; // SDK-only source being rebuilt.
    if (digest(await readFile(join(root, 'extensions/font-features', name))) !== expected) throw Error('Native source provenance changed: ' + name);
  }
  const sourceHashes = { ...previousManifest.sourceHashes };
  for (const name of [...sdkPatches, ...sdkCompanions]) {
    const key = name.startsWith('font-features/') ? name.slice('font-features/'.length) : '../' + name;
    sourceHashes[key] = digest(await readFile(join(root, 'extensions', name)));
  }
  const revision = digest(Buffer.from(JSON.stringify({ hashes: previousManifest.hashes, sourceHashes, sdk: hashes })));
  await writeFile(manifestPath, JSON.stringify({ ...previousManifest, sourceHashes, sdk: hashes, revision }, null, 2));
}
console.log(JSON.stringify({ version: '10.0.0-169', hashes }));

}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main();
