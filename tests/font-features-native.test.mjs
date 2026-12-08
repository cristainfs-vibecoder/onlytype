import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles(
  'validation/sources/sdkjs/common/libfont/engine/fonts_native.js');
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

test('the native bridge carries generic settings and Unicode text without browser-only string helpers', { skip }, async () => {
  const source = await readFile(new URL('../validation/sources/sdkjs/common/libfont/engine/fonts_native.js', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('AscFonts.HB_ShapeText = function'), source.indexOf('AscFonts.Hyphen_Init ='));
  let captured;
  const context = { AscFonts: {}, hb_cache_languages: {}, g_return_obj_count: {}, Uint8Array,
    g_native_engine: { HB_LanguageFromString: () => 1, HB_FontMalloc: () => 2, HB_ShapeText: (...args) => { captured = args; return new Uint8Array(12); } } };
  vm.runInNewContext(body, context);
  let font;
  const fontFile = { GetFace: () => 1, GetHBFont: () => font, SetHBFont: value => { font = value; } };
  const text = new TextEncoder().encode('Ação 0123\0');
  const reader = { init: () => {}, readUInt: () => 12, readPointer64: () => 0 };
  const result = context.AscFonts.HB_ShapeText(fontFile, { pointer: text }, { flags: 3, settings: 'ss02=1;zero=1' }, 0, 4, 'pt', reader);
  assert.equal(result.error, 0);
  assert.equal(new TextDecoder().decode(captured[2]), 'ss02=1;zero=1\nAção 0123\0');
  assert.equal(captured[3] >>> 0, 0x80000003);
  context.AscFonts.HB_ShapeText(fontFile, { pointer: text }, 3, 0, 4, 'pt', reader);
  assert.equal(captured[2], text);
  assert.equal(captured[3], 3);
});
