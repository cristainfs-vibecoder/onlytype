import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir, copyFile, mkdtemp, rm } from 'node:fs/promises';
import { constants } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { transform } from '../style-editor/ui/node_modules/esbuild/lib/main.js';
import { wheelSourceNames } from '../wheel-zoom/assets.mjs';

const run = promisify(execFile);
const root = fileURLToPath(new URL('../../', import.meta.url));
const sdk = join(root, 'validation/sources/sdkjs');
const upstream = (await run('git', ['-C', sdk, 'rev-parse', 'HEAD'])).stdout.trim();
if (upstream !== '3679e0375a758d7dc59d31337a45461be3525ed8') throw new Error('SDK source revision is not recognized');
const builderSource = await readFile(join(sdk, 'word/apiBuilder.js'), 'utf8');
await run('git', ['-C', sdk, 'apply', '--reverse', '--check', '--include=word/apiBuilder.js', '--include=word/Editor/Table.js', join(root, 'extensions/style-editor/sdkjs.patch')]);
if (!builderSource.includes('ApiRange.prototype.GetFontFeatureContext')) throw new Error('Apply the maintained font feature patch before building');
// The incremental patch must be present in the source tree, not merely listed in provenance.
// spacing.patch composes inheritance + spacing on the same style transport.
// Apply it after sdkjs.patch instead of inheritance.patch; verify exact source.
// The composer extends the same final config entry as the spacing patch.
// Verify its exact base config instead of pretending the two hunks are disjoint.
const composerConfig = await readFile(join(sdk, 'configs/word.json'), 'utf8');
const baseConfig = composerConfig.replace(',\n\t\t\t"word/Editor/ParagraphComposer.js",\n\t\t\t"word/Editor/ParagraphOptical.js"', '');
if (createHash('sha256').update(baseConfig).digest('hex') !== 'ac0f74d76c2916b967328b348b47d6082958c7514b9a2965a6258429121fb5db') throw Error('Unknown SDK config under composer patch');
await run('git', ['-C', sdk, 'apply', '--reverse', '--check', '--exclude=configs/word.json', join(root, 'extensions/contextual-indent/spacing.patch')]);
if (await readFile(join(root, 'extensions/contextual-indent/spacing.js'), 'utf8') !== await readFile(join(sdk, 'word/Editor/ContextualParagraphSpacing.js'), 'utf8')) throw Error('Contextual spacing source differs from its maintained patch');
await run('git', ['-C', sdk, 'apply', '--reverse', '--check', join(root, 'extensions/notes/sdkjs.patch')]);
await run('git', ['-C', sdk, 'apply', '--reverse', '--check', join(root, 'extensions/hyphenation/sdkjs.patch')]);
await run('git', ['-C', sdk, 'apply', '--reverse', '--check', join(root, 'extensions/grid/sdkjs.patch')]);
await run('git', ['-C', sdk, 'apply', '--reverse', '--check', join(root, 'extensions/font-features/numbering.patch')]);
const composerPatch = join(root, 'extensions/paragraph-composer/sdkjs.patch');
const widthPatch = join(root, 'extensions/paragraph-composer/width-sdkjs.patch');
const lastLinePatch = join(root, 'extensions/paragraph-composer/last-line-sdkjs.patch');
const percentagesPatch = join(root, 'extensions/paragraph-composer/percentages-sdkjs.patch');
const thumbnailsPatch = join(root, 'extensions/paragraph-composer/style-thumbnails-sdkjs.patch');
const scrollPatch = join(root, 'extensions/vertical-scroll/sdkjs.patch');
const viewportPatch = join(root, 'extensions/viewport-render/sdkjs.patch');
const wheelSources = wheelSourceNames.map(name => '../wheel-zoom/' + name);
const phaseSources = ['cache.js', 'cache.test.mjs', 'manifest.json', 'prepare.py', 'sdkjs.patch'].map(name => '../glyph-phase/' + name);
await run('git', ['-C', sdk, 'apply', '--reverse', '--check', viewportPatch]);
const patchCheck = await mkdtemp(join(tmpdir(), 'onlyoffice-composer-check-'));
try {
  const patchText = (await Promise.all([composerPatch, widthPatch, lastLinePatch, percentagesPatch, thumbnailsPatch, scrollPatch, viewportPatch].map(path => readFile(path, 'utf8')))).join('');
  for (const [, path] of patchText.matchAll(/^--- a\/(.+)$/gm)) {
    await mkdir(dirname(join(patchCheck, path)), { recursive: true });
    await copyFile(join(sdk, path), join(patchCheck, path));
  }
  await run('git', ['apply', '--reverse', widthPatch], { cwd: patchCheck });
  await run('git', ['apply', '--reverse', viewportPatch], { cwd: patchCheck });
  await run('git', ['apply', '--reverse', '--check', scrollPatch], { cwd: patchCheck });
  await run('git', ['apply', '--reverse', thumbnailsPatch], { cwd: patchCheck });
  await run('git', ['apply', '--reverse', percentagesPatch], { cwd: patchCheck });
  await run('git', ['apply', '--reverse', lastLinePatch], { cwd: patchCheck });
  await run('git', ['apply', '--reverse', '--check', composerPatch], { cwd: patchCheck });
} finally {
  await rm(patchCheck, { recursive: true, force: true });
}
// A manifest with a phase loader must correspond to the exact maintained SDK patch.
const phaseManifest = await readFile(join(root, 'extensions/font-features/assets/manifest.json'), 'utf8').then(JSON.parse);
if (phaseManifest.hashes['fonts.js']) {
  await run('python3', [join(root, 'extensions/glyph-phase/prepare.py'), '--check', '--under-viewport', '--under-width-adjustment']);
}
const composerSource = await readFile(join(root, 'extensions/paragraph-composer/engine.js'));
const lastLineSource = await readFile(join(root, 'extensions/paragraph-composer/last-line.js'));
await writeFile(join(sdk, 'word/Editor/ParagraphComposer.js'), Buffer.concat([composerSource, lastLineSource]));
const opticalSource = await readFile(join(root, 'extensions/paragraph-composer/optical.js'));
await writeFile(join(sdk, 'word/Editor/ParagraphOptical.js'), opticalSource);
await copyFile(join(root, 'extensions/font-features/assets/shaper.js'), join(sdk, 'common/libfont/engine/opentype.js'));
await run('python3', ['build/build.py', '--product', 'word'], {
  cwd: sdk, env: { ...process.env, PRODUCT_VERSION: '10.0.0', BUILD_NUMBER: '169' }, maxBuffer: 65536,
});
const backup = join(root, 'validation/opentype/baseline-sdk');
await mkdir(backup, { recursive: true });
await mkdir(join(root, 'validation/engine-built'), { recursive: true });
const hashes = {};
for (const name of ['sdk-all.js', 'sdk-all-min.js']) {
  const target = join(root, 'validation/engine-built', name);
  await copyFile(target, join(backup, name), constants.COPYFILE_EXCL).catch(error => { if (error.code !== 'EEXIST') throw error; });
  const source = await readFile(join(sdk, 'deploy/sdkjs/word', name), 'utf8');
  const result = await transform(source, { minify: true, target: 'es2015', legalComments: 'eof' });
  await writeFile(target, result.code);
  hashes[name] = createHash('sha256').update(result.code).digest('hex');
}
await writeFile(join(root, 'validation/opentype/sdk-build.json'), JSON.stringify({ version: '10.0.0-169', upstream, hashes }, null, 2));
// Reuse the verified native build when only the SDK changes. Its bytes and source
// provenance must still match; rebuilding codecs is unrelated to this API fix.
const manifestPath = join(root, 'extensions/font-features/assets/manifest.json');
const previousManifest = await readFile(manifestPath, 'utf8').then(JSON.parse).catch(error => { if (error.code !== 'ENOENT') throw error; return null; });
if (previousManifest) {
  const digest = bytes => createHash('sha256').update(bytes).digest('hex');
  for (const [name, expected] of Object.entries(previousManifest.hashes)) {
    if (digest(await readFile(join(root, 'extensions/font-features/assets', name))) !== expected) throw Error('Native build changed: ' + name);
  }
  for (const [name, expected] of Object.entries(previousManifest.sourceHashes)) {
    if (phaseSources.includes(name) || name === '../vertical-scroll/sdkjs.patch' || name === '../viewport-render/sdkjs.patch') continue; // SDK-only sources verified above.
    if (wheelSources.includes(name)) continue; // Web controller rebuilt on installation.
    if (name === '../grid/sdkjs.patch' || name === '../hyphenation/sdkjs.patch' || name === '../contextual-indent/spacing.patch' || name === '../style-editor/sdkjs.patch' || name === '../contextual-indent/inheritance.patch' || name === '../notes/sdkjs.patch' || name === 'numbering.patch' || name.startsWith('../paragraph-composer/')) continue; // SDK-only source being rebuilt.
    if (digest(await readFile(join(root, 'extensions/font-features', name))) !== expected) throw Error('Native source provenance changed: ' + name);
  }
  const sourceHashes = { ...previousManifest.sourceHashes, '../hyphenation/sdkjs.patch': digest(await readFile(join(root, 'extensions/hyphenation/sdkjs.patch'))), '../contextual-indent/spacing.patch': digest(await readFile(join(root, 'extensions/contextual-indent/spacing.patch'))), 'numbering.patch': digest(await readFile(join(root, 'extensions/font-features/numbering.patch'))), '../notes/sdkjs.patch': digest(await readFile(join(root, 'extensions/notes/sdkjs.patch'))), '../style-editor/sdkjs.patch': digest(await readFile(join(root, 'extensions/style-editor/sdkjs.patch'))), '../contextual-indent/inheritance.patch': digest(await readFile(join(root, 'extensions/contextual-indent/inheritance.patch'))) };
  sourceHashes['../grid/sdkjs.patch'] = digest(await readFile(join(root, 'extensions/grid/sdkjs.patch')));
  sourceHashes['../paragraph-composer/width-sdkjs.patch'] = digest(await readFile(widthPatch));
  sourceHashes['../paragraph-composer/engine.js'] = digest(composerSource);
  sourceHashes['../paragraph-composer/last-line.js'] = digest(lastLineSource);
  sourceHashes['../paragraph-composer/last-line-sdkjs.patch'] = digest(await readFile(lastLinePatch));
  sourceHashes['../paragraph-composer/percentages-sdkjs.patch'] = digest(await readFile(percentagesPatch));
  sourceHashes['../paragraph-composer/style-thumbnails-sdkjs.patch'] = digest(await readFile(thumbnailsPatch));
  sourceHashes['../paragraph-composer/optical.js'] = digest(opticalSource);
  sourceHashes['../paragraph-composer/sdkjs.patch'] = digest(await readFile(join(root, 'extensions/paragraph-composer/sdkjs.patch')));
  sourceHashes['../vertical-scroll/sdkjs.patch'] = digest(await readFile(scrollPatch));
  sourceHashes['../viewport-render/sdkjs.patch'] = digest(await readFile(viewportPatch));
  for (const name of wheelSources)
    sourceHashes[name] = digest(await readFile(join(root, 'extensions/font-features', name)));
  if (previousManifest.hashes['fonts.js']) {
    for (const name of phaseSources)
      sourceHashes[name] = digest(await readFile(join(root, 'extensions/font-features', name)));
  }
  const revision = digest(Buffer.from(JSON.stringify({ hashes: previousManifest.hashes, sourceHashes, sdk: hashes })));
  await writeFile(manifestPath, JSON.stringify({ ...previousManifest, sourceHashes, sdk: hashes, revision }, null, 2));
}
console.log(JSON.stringify({ version: '10.0.0-169', hashes }));
