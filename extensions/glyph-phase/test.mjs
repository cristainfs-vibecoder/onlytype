import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export async function verifyPhaseBridge() {
  const binary = await readFile(new URL('phase.wasm', import.meta.url));
  const fixture = await readFile(new URL('fixture.wasm', import.meta.url));
  const manifest = JSON.parse(await readFile(new URL('manifest.json', import.meta.url)));
  assert.equal(createHash('sha256').update(binary).digest('hex'), manifest.phaseWasm);
  const module = await WebAssembly.compile(binary);
  assert.deepEqual(WebAssembly.Module.imports(module), [{ module: 'env', name: 'memory', kind: 'memory' }]);
  const memory = new WebAssembly.Memory({ initial: 1 });
  const { instance: state } = await WebAssembly.instantiate(fixture, { env: { memory } });
  // Exercise the distributed bridge, not another copy linked into the fixture.
  const { instance: bridge } = await WebAssembly.instantiate(binary, { env: { memory } });
  const e = state.exports, translate = bridge.exports.phase_translate;
  let face = e.fixture(1), checks = 0;
  function check(value, expected) { assert.equal(value, expected); checks++; }
  check(translate(face, 999, 500, 16, 32), 0); check(e.point(0, 0), -32);
  check(translate(face, 1000, 500, 0, 0), 1); check(e.point(0, 1), 72);
  check(translate(face, 1000, 500, 16, 32), 1); check(e.point(0, 0), -16);
  check(e.point(0, 1), 40); check(e.advance(), 512);
  check(translate(face, 1000, 500, 64, 0), 0); check(translate(0, 1000, 500, 0, 0), 0);
  face = e.fixture(0); check(translate(face, 1000, 500, 16, 0), 0);
  return { checks, passed: true, wasmBytes: binary.length };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(await verifyPhaseBridge()));
}
