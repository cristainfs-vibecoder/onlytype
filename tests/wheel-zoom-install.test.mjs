import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { gunzipSync, gzipSync } from 'node:zlib';
import { digest, installFontFeatures } from '../extensions/font-features/install-core.mjs';
import { loadWheelZoomAssets } from '../extensions/wheel-zoom/assets.mjs';

const manifest = JSON.parse(await readFile(new URL('../extensions/font-features/assets/manifest.json', import.meta.url)));
const assets = await loadWheelZoomAssets(manifest.sourceHashes);

test('a controller source different from the build manifest is refused', async () => {
  const hashes = { ...manifest.sourceHashes, '../wheel-zoom/patch.mjs': '0'.repeat(64) };
  await assert.rejects(loadWheelZoomAssets(hashes), /hash mismatch: patch.mjs/);
});

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'onlyoffice-wheel-install-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  // A legacy installation did not track the controller and might use a
  // different gzip stream with the same upstream JavaScript.
  const baseline = { sdk: Buffer.from('previous SDK'), ...assets.original,
    'DocumentHolder.js.gz': gzipSync(assets.original['DocumentHolder.js'], { level: 1 }) };
  let live = { ...baseline }, fail = false, writes = 0;
  const options = {
    directory, names: ['sdk'], baseline, source: baseline, revision: 'a'.repeat(64),
    ensureIdle: async () => {}, readAsset: async name => live[name],
    putAsset: async (name, bytes) => { live[name] = bytes; writes++; },
    flush: async () => { if (fail) { fail = false; throw Error('cache reload failed'); } },
  };
  await installFontFeatures({ ...options, mode: 'enable' });
  const snapshotPath = join(directory, 'legacy.json');
  await writeFile(snapshotPath, await readFile(join(directory, 'state.json')));
  return {
    baseline, snapshotPath, get live() { return live; }, get writes() { return writes; },
    failFlush() { fail = true; },
    candidate: {
      ...options, names: Object.keys(baseline), source: { sdk: Buffer.from('new SDK'), ...assets.patched },
      baselineAdditions: Object.fromEntries(Object.entries(assets.original).map(([name, bytes]) => [name, digest(bytes)])),
      baselineAssets: assets.original, revision: 'b'.repeat(64),
    },
  };
}

test('installs the measured controller with the SDK and restores a legacy snapshot', async t => {
  const f = await fixture(t);
  await installFontFeatures({ ...f.candidate, mode: 'enable' });
  assert.equal(digest(f.live['DocumentHolder.js']), '75c1ef5435c4bd07d17a27133729dc7f96a31095297edfb3da2ae3158f3440d8');
  assert.deepEqual(gunzipSync(f.live['DocumentHolder.js.gz']), f.live['DocumentHolder.js']);
  await installFontFeatures({ ...f.candidate, mode: 'restore', snapshotPath: f.snapshotPath });
  assert.equal(digest(f.live.sdk), digest(f.baseline.sdk));
  assert.deepEqual(f.live['DocumentHolder.js'], f.baseline['DocumentHolder.js']);
  assert.deepEqual(gunzipSync(f.live['DocumentHolder.js.gz']), f.baseline['DocumentHolder.js']);
});

test('unknown controller is refused and a cache reload failure restores the whole live pair', async t => {
  const f = await fixture(t);
  const writes = f.writes;
  f.live['DocumentHolder.js'] = Buffer.from('foreign controller');
  await assert.rejects(installFontFeatures({ ...f.candidate, mode: 'enable' }), /Unknown/);
  assert.equal(f.writes, writes);
  f.live['DocumentHolder.js'] = f.baseline['DocumentHolder.js'];
  f.failFlush();
  await assert.rejects(installFontFeatures({ ...f.candidate, mode: 'enable' }), /cache reload failed/);
  assert.deepEqual(f.live, f.baseline);
});
