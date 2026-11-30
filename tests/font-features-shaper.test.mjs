import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

test('the built engine uses the native raster cache for normal and fallback glyphs', async () => {
  const sdk = await readFile(new URL('../validation/engine-built/sdk-all.js', import.meta.url), 'utf8');
  const match = sdk.match(/this\.GetString2C=(function\([\s\S]+?),this\.GetChar=/);
  assert.ok(match);
  const draw = vm.runInNewContext(`(${match[1]})`, { e: undefined, l: { glyphstateMiss: 2 } });
  for (const eState of [0, 1]) {
    const calls = [], bitmap = {}, metrics = {};
    const raster = { eState, oBitmap: bitmap, bBitmap: true, oMetrics: metrics, fAdvanceX: 12 };
    const font = { m_bStringGID: true, m_arrCacheSizesGid: [], m_fCharSpacing: 1,
      CacheGlyph: (...args) => { calls.push(args); return raster; } };
    const glyph = { lUnicode: 42 };
    const string = { m_pGlyphsBuffer: [glyph], m_fX: 3.25, m_fY: 5.75, m_arrCTM: [1, 0, 0, 1, 0, 0] };
    draw.call(font, string);
    assert.deepEqual(calls, [[42, true]]);
    assert.equal(glyph.oBitmap, bitmap);
    assert.equal(glyph.oMetrics, metrics);
    assert.equal(string.m_fEndX, 16.25);
    string.m_fX += 0.25;
    draw.call(font, string);
    assert.equal(calls.length, 1, 'fractional movement reuses the same native bitmap');
    assert.equal(glyph.oBitmap, bitmap);
  }
});

test('native integer glyph positioning preserves paragraph width adjustment and clipping', async () => {
  const sdk = await readFile(new URL('../validation/engine-built/sdk-all.js', import.meta.url), 'utf8');
  const match = sdk.match(/prototype\.private_FillGlyph=(function\([\s\S]+?),\w+\.prototype\.private_FillGlyphC=/);
  assert.ok(match);
  const paint = vm.runInNewContext(`(${match[1]})`);
  for (const scale of [undefined, 0.95, 1.05]) {
    for (const clip of [null, { l: 0, t: 0, r: 100, b: 100 }]) {
      const calls = [], canvas = {};
      const glyph = { fX: 0.2, fY: 0.1, oBitmap: { nWidth: 10, nHeight: 12, nX: 2, nY: 8,
        oGlyphData: { checkColor() {} }, draw: (...args) => calls.push(args), drawCropInRect: (...args) => calls.push(args) } };
      paint.call({ m_oFontManager: { m_oGlyphString: { m_fX: 10.2, m_fY: 20.2 } },
        m_oBrush: { Color1: { R: 0, G: 0, B: 0 } }, m_oContext: canvas, TextClipRect: clip, paragraphGlyphScale: scale }, glyph);
      assert.deepEqual(calls, [clip ? [canvas, 12, 12, clip] : scale ? [canvas, 12 + 2 * (scale - 1), 12, 10 * scale] : [canvas, 12, 12]]);
    }
  }
});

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
