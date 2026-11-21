import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { verifyPhaseBridge } from '../extensions/glyph-phase/test.mjs';
import { assertGlyphPhaseRoot } from '../extensions/glyph-phase/install.mjs';
import { installFontFeatures, digest } from '../extensions/font-features/install-core.mjs';
import '../extensions/glyph-phase/cache.test.mjs';

test('the distributed phase bridge translates the existing outline and preserves advances', async () => {
  const result = await verifyPhaseBridge();
  assert.equal(result.passed, true);
  assert.equal(result.wasmBytes, 285);
});
test('the loader embeds that bridge only after the original WASM memory is ready', async () => {
  const source = await readFile(new URL('../extensions/font-features/assets/fonts.js', import.meta.url), 'utf8');
  const binary = await readFile(new URL('../extensions/glyph-phase/phase.wasm', import.meta.url));
  const manifest = JSON.parse(await readFile(new URL('../extensions/glyph-phase/manifest.json', import.meta.url)));
  const block = /try \{\n var nativePhase = .*?\n AscFonts\.FT_Phase_Translate = nativePhase\.exports\.phase_translate;\n\} catch\(e\) \{ console\.warn\("Glyph phase bridge unavailable",e\); \}\n/g;
  assert.equal([...source.matchAll(block)].length, 1);
  assert.ok(source.includes('wasmMemory=wasmExports["Da"];try {\n var nativePhase'));
  assert.ok(source.includes('atob("' + binary.toString('base64') + '")'));
  const hash = value => createHash('sha256').update(value).digest('hex');
  assert.equal(hash(source.replace(block, '')), manifest.originalLoader);
  assert.equal(hash(source), manifest.phaseLoader);
});
test('activation accepts the configured production and dedicated test instances only', () => {
  assert.doesNotThrow(() => assertGlyphPhaseRoot('/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE-testes/app'));
  assert.throws(() => assertGlyphPhaseRoot('/workspace/ONLYOFFICE-testes/app'));
  assert.throws(() => assertGlyphPhaseRoot('/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE/'));
  assert.throws(() => assertGlyphPhaseRoot('/Applications/OnlyOffice/'));
  assert.throws(() => assertGlyphPhaseRoot('/Applications/OtherOffice/'));
  assert.throws(() => assertGlyphPhaseRoot('/workspace/ONLYOFFICE'), /instância/);
  assert.throws(() => assertGlyphPhaseRoot('/workspace/other/app'), /instância/);
});

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'onlyoffice-glyph-tuple-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const baseline = { sdk: Buffer.from('native SDK'), 'fonts.js': Buffer.from('native loader'), 'fonts.js.gz': gzipSync(Buffer.from('native loader')), metadata: Buffer.from('native metadata') };
  const source = { sdk: Buffer.from('phase SDK'), 'fonts.js': Buffer.from('phase loader'), 'fonts.js.gz': gzipSync(Buffer.from('phase loader')), metadata: Buffer.from('phase metadata') };
  let live = { ...baseline }, writes = 0, fail = false;
  const options = { directory, names: Object.keys(baseline), source, baseline, revision: 'b'.repeat(64), ensureIdle: async () => {},
    readAsset: async name => live[name], putAsset: async (name, bytes) => { writes++; live[name] = bytes; },
    flush: async () => { if (fail) { fail = false; throw Error('publication interrupted'); } } };
  return { options, baseline, source, get live() { return live; }, get writes() { return writes; }, fail() { fail = true; } };
}
test('SDK, phase loader, gzip and cache revision are restored together', async t => {
  const f = await fixture(t);
  await installFontFeatures({ ...f.options, mode: 'enable' });
  assert.deepEqual(f.live, f.source);
  await installFontFeatures({ ...f.options, mode: 'disable' });
  assert.deepEqual(f.live, f.baseline);
});
test('an interrupted phase publication rolls back the complete tuple', async t => {
  const f = await fixture(t); f.fail();
  await assert.rejects(installFontFeatures({ ...f.options, mode: 'enable' }), /interrupted/);
  assert.deepEqual(f.live, f.baseline);
  assert.equal((await installFontFeatures({ ...f.options, mode: 'verify' })).verified, true);
});
test('unknown phase loader bytes cannot be adopted as a baseline', async t => {
  const f = await fixture(t);
  f.live['fonts.js'] = Buffer.from('foreign loader');
  await assert.rejects(installFontFeatures({ ...f.options, mode: 'enable' }), /Unknown/);
  assert.equal(f.writes, 0);
});
test('legacy SDK snapshots restore newly added font assets from pinned rollback blobs', async t => {
  const f = await fixture(t);
  const oldNames = ['sdk', 'metadata'];
  await installFontFeatures({ ...f.options, names: oldNames, mode: 'enable', source: f.baseline });
  const snapshotPath = join(f.options.directory, 'legacy-snapshot.json');
  await writeFile(snapshotPath, await readFile(join(f.options.directory, 'state.json')));
  const additions = { 'fonts.js': digest(f.baseline['fonts.js']), 'fonts.js.gz': digest(f.baseline['fonts.js.gz']) };
  await installFontFeatures({ ...f.options, baselineAdditions: additions, mode: 'enable' });
  await installFontFeatures({ ...f.options, baselineAdditions: additions, mode: 'restore', snapshotPath });
  assert.deepEqual(f.live, f.baseline);
});
test('legacy snapshots reject a foreign loader when its original backup is missing', async t => {
  const f = await fixture(t);
  await installFontFeatures({ ...f.options, names: ['sdk', 'metadata'], mode: 'enable', source: f.baseline });
  f.live['fonts.js'] = f.source['fonts.js'];
  const count = f.writes;
  await assert.rejects(installFontFeatures({ ...f.options, baselineAdditions: { 'fonts.js': digest(f.baseline['fonts.js']), 'fonts.js.gz': digest(f.baseline['fonts.js.gz']) }, mode: 'verify' }), /Unknown extension baseline/);
  assert.equal(f.writes, count);
});

async function glyphStringFixture(phase, state = 1) {
  const source = await readFile(new URL('../extensions/glyph-phase/glyph-string.js', import.meta.url), 'utf8');
  const { runInNewContext } = await import('node:vm');
  const raster = { normal: true }, variant = { phase: true }, calls = [];
  const scope = { AscFonts: { GlyphPhaseExperiment: {enabled:phase}, FT_Phase_Translate() {} }, EGlyphState: {glyphstateNormal:1,glyphstateDefault:2,glyphstateMiss:3}, phaseBitmap: () => variant };
  runInNewContext(source, scope);
  const font = {m_bIsTransform:false,m_bStringGID:true,m_pFaceInfo:{family_name:'Minion 3'},m_arrCacheSizes:[],m_arrCacheSizesGid:[],m_fCharSpacing:0,
    CacheGlyph(code, isRaster) { calls.push(isRaster); return {eState:state,oBitmap:isRaster?raster:null,bBitmap:isRaster,fAdvanceX:12,oMetrics:{}}; }};
  const glyph = {lUnicode:0}, string = {m_pGlyphsBuffer:[glyph],m_fX:10.25,m_fY:20.5,m_arrCTM:[1,0,0,1,0,0]};
  return { draw() {scope.GetString2C.call(font,string);return glyph;},calls,raster,variant };
}
test('phase rendering retains the native default glyph bitmap', async () => {
  const f = await glyphStringFixture(true, 2);
  assert.equal(f.draw().oBitmap, f.raster);
  assert.deepEqual(f.calls, [false,true]);
});
test('a normal phase glyph does not create a redundant integer mask', async () => {
  const f = await glyphStringFixture(true);
  assert.equal(f.draw().oBitmap, f.variant);
  f.draw();assert.deepEqual(f.calls,[false]);
});

test('macOS desktop uses standard glyph rendering and software glyph surfaces', async () => {
  const { runInNewContext } = await import('node:vm');
  const patch = await readFile(new URL('../extensions/glyph-phase/sdkjs.patch', import.meta.url), 'utf8');
  const init = patch.split('\n').filter(line => /^[ +]/.test(line)).map(line => line.slice(1)).join('\n');
  const contextCall = init.match(/this\.m_oContext = isMacDesktop\s*\?[^;]+;/)?.[0];
  assert.ok(contextCall, 'glyph surface selection must be present in the SDK patch');
  const cache = await readFile(new URL('../extensions/glyph-phase/cache.js', import.meta.url), 'utf8');
  for (const [isMacOs, desktop, expected] of [[true, true, true], [true, false, false], [false, true, false]]) {
    const context = {}, calls = [];
    const canvas = { getContext(type, options) { calls.push(['software', type, options.willReadFrequently]); return context; } };
    const scope = { AscFonts: {}, AscCommon: { AscBrowser: { isMacOs, getContext2D(value) {
      assert.equal(value, canvas); calls.push(['native']); return context;
    } } }, window: { webkit: { messageHandlers: desktop ? { desktopReady: {} } : {} } } };
    runInNewContext(cache, scope);
    const glyph = { m_oCanvas: canvas };
    runInNewContext('(function () {' + contextCall + '})', scope).call(glyph);
    assert.equal(scope.AscFonts.GlyphPhaseExperiment.enabled, !expected);
    assert.deepEqual(calls, expected ? [['software', '2d', true]] : [['native']]);
    assert.equal(glyph.m_oContext, context);
  }
});
