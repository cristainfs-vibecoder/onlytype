import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

test('the optional shaper does not register an anonymous AMD module in the editor', async () => {
  let defined = false;
  const define = () => { defined = true; }; define.amd = {};
  const context = { define, document: { currentScript: null } };
  vm.runInNewContext(await readFile(new URL('../extensions/font-features/assets/shaper.js', import.meta.url), 'utf8'), context);
  assert.equal(defined, false);
  assert.equal(typeof context.OnlyOfficeOpenType, 'function');
});

async function shaper() {
  const source = await readFile(new URL('../extensions/font-features/assets/shaper.js', import.meta.url), 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  const context = { WebAssembly, Uint8Array, ArrayBuffer, TextDecoder, TextEncoder, atob, console,
    window: {}, document: { currentScript: null }, location: { href: 'http://localhost/' } };
  vm.runInNewContext(source, context);
  assert.equal(typeof context.OnlyOfficeOpenType, 'function', 'The feature-aware shaper must be compiled from pinned sources');
  return context.OnlyOfficeOpenType();
}

test('the feature-aware shaper selects real font glyphs and retains source character clusters', async () => {
  const module = await shaper();
  const font = await readFile('/Library/Fonts/Equity OT A Regular.otf');
  const memory = module._malloc(font.length);
  module.HEAPU8.set(font, memory);
  const face = module._ot_create_font(memory, font.length, 0);
  assert.ok(face);
  const string = value => { const bytes = new TextEncoder().encode(value + '\0'); const pointer = module._malloc(bytes.length); module.HEAPU8.set(bytes, pointer); return pointer; };
  const text = string('0123456789');
  const language = string('en');
  const off = string('ss02=0');
  const on = string('ss02=1');
  const shape = features => {
    const pointer = module._ot_shape(face, text, 10, 0, 0x4c61746e, 4, language, features);
    assert.ok(pointer);
    const view = new DataView(module.HEAPU8.buffer);
    const size = view.getUint32(pointer, true);
    const glyphs = [];
    const clusters = [];
    for (let pos = pointer + 4; pos < pointer + size; pos += 26) {
      glyphs.push(view.getUint32(pos + 2, true));
      clusters.push(view.getUint32(pos + 6, true));
    }
    module._free(pointer);
    return { glyphs, clusters };
  };
  const normal = shape(off), alternate = shape(on);
  assert.notDeepEqual(alternate.glyphs, normal.glyphs);
  assert.deepEqual(alternate.clusters, normal.clusters);
  assert.equal(alternate.glyphs.length, 10);
  for (const pointer of [text, language, off, on]) module._free(pointer);
  module._ot_destroy_font(face);
});
