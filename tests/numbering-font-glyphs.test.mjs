import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Numbering/Num.js',
  'validation/sources/sdkjs/common/bidi/bidi-common.js',
  'validation/sources/sdkjs/common/bidi/bidi-brackets.js',
  'validation/sources/sdkjs/common/bidi/bidi-types.js',
  'validation/sources/sdkjs/common/bidi/unicode-data.js',
  'validation/sources/sdkjs/word/Editor/Paragraph/bidi-flow.js',
  'validation/sources/sdkjs/common/libfont/grapheme.js');
describe('numbering-font-glyphs', { skip }, async () => {
const sdk = new URL('../validation/sources/sdkjs/', import.meta.url);
const numbering = await readFile(new URL('word/Editor/Numbering/Num.js', sdk), 'utf8');
const wasmSource = await readFile(new URL('../extensions/font-features/assets/shaper.js', import.meta.url), 'utf8');
const wasmContext = { WebAssembly, Uint8Array, ArrayBuffer, TextDecoder, TextEncoder, atob, console,
  window: {}, document: { currentScript: null }, location: { href: 'http://localhost/' } };
vm.runInNewContext(wasmSource, wasmContext);
const module = wasmContext.OnlyOfficeOpenType();
const font = await readFile('/Library/Fonts/Equity OT A Regular.otf');
const memory = module._malloc(font.length);
module.HEAPU8.set(font, memory);
const face = module._ot_create_font(memory, font.length, 0);
assert.ok(face);
test.after(() => module._ot_destroy_font(face));

function shape(text, features, script = 0x4c61746e, direction = 4, selectedFace = face) {
  const pointers = [];
  const string = value => {
    const bytes = new TextEncoder().encode(value + '\0'), p = module._malloc(bytes.length);
    module.HEAPU8.set(bytes, p); pointers.push(p); return p;
  };
  const input = string(text), language = string('en'), settings = string(features || 'ss02=0');
  const result = module._ot_shape(selectedFace, input, new TextEncoder().encode(text).length, 0, script, direction, language, settings);
  assert.ok(result);
  try {
    const view = new DataView(module.HEAPU8.buffer), size = view.getUint32(result, true), glyphs = [];
    for (let p = result + 4; p < result + size; p += 26) glyphs.push({
      id: view.getUint32(p + 2, true), cluster: view.getUint32(p + 6, true),
      x: view.getInt32(p + 10, true), y: view.getInt32(p + 14, true),
      dx: view.getInt32(p + 18, true), dy: view.getInt32(p + 22, true),
    });
    return glyphs;
  } finally { module._free(result); pointers.forEach(p => module._free(p)); }
}

async function renderer(selectedFace = face) {
  const paints = [], shaping = [], fonts = [];
  let currentSize = 12;
  const c = { AscWord: { fontslot_ASCII: 0, GetFontSlotByTextPr: () => 0 }, AscFonts: {},
    AscCommon: { vertalign_Baseline: 0, vaKSize: .65, FontNameMap: { GetName: () => 'Equity OT A' } },
    numbering_lvltext_Text: 1, numbering_lvltext_Num: 2, CNum: function() {} };
  c.window = c;
  vm.createContext(c);
  vm.runInContext(`String.prototype.getUnicodeIterator = function() { const a=Array.from(this, x=>x.codePointAt(0)); let i=0; return {check:()=>i<a.length, value:()=>a[i], next:()=>i++}; };`, c);
  for (const path of ['common/bidi/bidi-common.js', 'common/bidi/bidi-brackets.js', 'common/bidi/bidi-types.js',
    'common/bidi/unicode-data.js', 'word/Editor/Paragraph/bidi-flow.js', 'common/libfont/grapheme.js']) {
    vm.runInContext(await readFile(new URL(path, sdk), 'utf8'), c);
  }
  // Real HarfBuzz/font bytes and the SDK grapheme registry/painter. Only the
  // browser font-loader boundary is adapted for this Node test.
  class StringShaper {
    constructor() { this.graphemes = []; this.widths = []; }
    Shape(codePoints, textPr) {
      const text = String.fromCodePoint(...codePoints); shaping.push({ text, features: textPr.FontFeatures });
      this.Buffer = codePoints; this.BufferIndex = 0; this.graphemes = []; this.widths = [];
      const clusters = new Map(); let byte = 0;
      Array.from(text).forEach((cp, index) => { clusters.set(byte, index); byte += new TextEncoder().encode(cp).length; });
      clusters.set(byte, codePoints.length);
      const shaped = shape(text, textPr.FontFeatures, 0x4c61746e, 4, selectedFace);
      shaped.forEach((g, index) => {
        c.AscFonts.InitGrapheme(0, 0);
        c.AscFonts.AddGlyphToGrapheme(g.id, g.x, g.y, g.dx, g.dy);
        const start = clusters.get(g.cluster), end = clusters.get(shaped[index + 1]?.cluster ?? byte);
        assert.ok(Number.isInteger(start) && Number.isInteger(end));
        const cp = codePoints.slice(start, end);
        const grapheme = c.AscFonts.GetGrapheme({ getCount: () => cp.length, get: i => cp[i] });
        this.BufferIndex = start;
        this.FlushGrapheme(grapheme, c.AscFonts.GetGraphemeWidth(grapheme), end - start, false);
      });
    }
    FlushGrapheme(g, width, count) { if (count > 0) { this.graphemes.push(g); this.widths.push(width); this.BufferIndex += count; } }
    GetGraphemes() { return this.graphemes; }
    GetWidths() { return this.widths; }
  }
  c.AscFonts.StringShaper = StringShaper;
  c.AscWord.stringShaper = new StringShaper();
  const context = {
    SetTextPr(pr) { currentSize = pr.FontSize; },
    SetFontSlot(slot, coeff = 1) { currentSize = 12 * coeff; },
    GetAscender: () => 4,
    SetFontInternal(name, size) { currentSize = size; fonts.push(size); },
    FillTextCode(x, y, cp) { paints.push({ legacy: cp, x, size: currentSize }); },
    MeasureCode(cp) { return { Width: shape(String.fromCodePoint(cp), 'ss02=0', 0x4c61746e, 4, selectedFace)[0].x * 25.4 / 72 / 64 / 576 * currentSize }; },
    tg(id, x, y, cps, dx) { paints.push({ id, x, size: currentSize, dx, codePoints: Array.from(cps) }); },
  };
  c.g_oTextMeasurer = context;
  const from = numbering.indexOf('CNum.prototype.Draw ='), to = numbering.indexOf('CNum.prototype.CreateFontCharMap =');
  assert.ok(from >= 0 && to > from);
  vm.runInContext(numbering.slice(from, to), c);
  const flow = numbering.indexOf('(function(){', numbering.indexOf('CNum.prototype.IsEqual ='));
  assert.ok(flow > to);
  vm.runInContext(numbering.slice(flow, numbering.indexOf('//--------------------------------------------------------export--------------------------------------------------------\nwindow', flow)), c);
  const number = new c.CNum();
  number.GetLvl = () => ({ GetLvlText: () => [{ Type: 2, Value: 0 }, { Type: 1, Value: '.' }], IsLegalStyle: () => false });
  number.private_GetNumberedLvlText = (level, value) => String(value);
  number.ApplyTextPrToCodePoint = () => null;
  const pr = features => ({ FontFeatures: features, FontSize: 12, VertAlign: 0, GetFontInfo: () => ({ Size: 12 }) });
  return { c, paints, shaping, fonts, context, number, pr };
}

test('numbering draws real tall-figure glyphs instead of Unicode-default glyphs', async () => {
  const r = await renderer();
  r.number.Draw(0, 0, r.context, 0, [1234567890], r.pr('ss02=0'), null, false);
  const off = r.paints.splice(0).map(p => p.id);
  r.number.Draw(0, 0, r.context, 0, [1234567890], r.pr('ss02=1'), null, false);
  const on = r.paints.map(p => p.id);
  assert.ok(on.every(id => Number.isInteger(id)), 'feature-aware numbering must paint glyph IDs');
  assert.notDeepEqual(on, off, 'the real Equity ss02 glyphs must change');
  assert.deepEqual(r.shaping.map(x => x.features), ['ss02=0', 'ss02=1']);
  assert.deepEqual(r.shaping.map(x => x.text), ['1234567890.', '1234567890.']);
});

test('numbering measurement equals the advance of the actual painted glyphs', async () => {
  const r = await renderer(), pr = r.pr('ss02=1');
  const measured = r.number.Measure(r.context, 0, [1234], pr, null);
  r.paints.length = 0;
  r.number.Draw(17, 0, r.context, 0, [1234], pr, null, false);
  const last = r.paints.at(-1);
  assert.ok(r.paints.every(p => Number.isInteger(p.id)), 'measurement cannot pass by retaining the default paint path');
  assert.ok(Math.abs(measured.Width - (last.x + last.dx - 17)) < 1e-9);
  assert.equal(measured.Ascent, 4);
});

test('numbering without feature settings retains its legacy path without shaping', async () => {
  const r = await renderer();
  r.number.Measure(r.context, 0, [12], r.pr(undefined), null);
  r.number.Draw(0, 0, r.context, 0, [12], r.pr(undefined), null, false);
  assert.deepEqual(r.paints.map(p => p.legacy), [49, 50, 46]);
  assert.equal(r.shaping.length, 0);
});

test('numbering keeps coefficient boundaries and native bidi order with feature glyphs', async () => {
  const r = await renderer();
  for (const rtl of [false, true]) {
    const draw = new r.c.AscWord.NumBidiDraw(); r.paints.length = 0; r.shaping.length = 0;
    draw.begin(0, 0, r.context, r.context, r.pr('ss02=1'), rtl);
    draw.addTextString(vm.runInContext('"12"', r.c), 1);
    draw.addTextString(vm.runInContext('"."', r.c), .65);
    draw.end();
    assert.deepEqual(r.shaping.map(x => x.text), ['12', '.']);
    assert.deepEqual([...new Set(r.paints.map(p => p.size))].sort((a,b)=>a-b), [7.800000000000001, 12]);
    assert.ok(r.paints.every(p => Number.isInteger(p.id)));
    assert.ok(draw.x > 0);
  }
});

test('feature glyphs preserve native mirrored brackets in a right-to-left marker', async () => {
  const r = await renderer(), sequences = [];
  for (const features of [undefined, 'ss02=1']) {
    const draw = new r.c.AscWord.NumBidiDraw(); r.paints.length = 0;
    draw.begin(0, 0, r.context, r.context, r.pr(features), true);
    draw.addTextString(vm.runInContext('"(12)"', r.c), 1);
    draw.end();
    sequences.push(r.paints.map(p => p.legacy ?? p.codePoints[0]));
  }
  assert.deepEqual(sequences[1], sequences[0]);
});

test('RTL scripts retain native character drawing instead of forcing LTR contextual glyphs', async () => {
  const r = await renderer();
  const draw = new r.c.AscWord.NumBidiDraw();
  draw.begin(0, 0, r.context, r.context, r.pr('ss02=1'), true);
  draw.addTextString(vm.runInContext('"اب"', r.c), 1);
  draw.end();
  assert.equal(r.shaping.length, 0);
  assert.ok(r.paints.every(p => Number.isInteger(p.legacy)));
  const measured = r.number.Measure(r.context, 0, ['اب'], r.pr('ss02=1'), null);
  assert.ok(measured.Width > 0);
  assert.equal(r.shaping.length, 0);
});

test('warm glyph aliases do not replace the original NBSP bidi type', async t => {
  const bytes = await readFile('/System/Library/Fonts/Supplemental/Arial.ttf'), memory = module._malloc(bytes.length);
  module.HEAPU8.set(bytes, memory);
  const arial = module._ot_create_font(memory, bytes.length, 0);
  assert.ok(arial);
  t.after(() => module._ot_destroy_font(arial));
  const r = await renderer(arial), sequences = [];
  r.c.AscWord.stringShaper.Shape([32], r.pr('ss02=1'));
  for (const features of [undefined, 'ss02=1']) {
    const draw = new r.c.AscWord.NumBidiDraw(); r.paints.length = 0;
    draw.begin(0, 0, r.context, r.context, r.pr(features), true);
    draw.addTextString(vm.runInContext('"1\\u00a0234"', r.c), 1);
    draw.end();
    sequences.push(r.paints.map(p => p.legacy ?? p.codePoints[0]).filter(cp => cp >= 48 && cp <= 57));
  }
  assert.deepEqual(sequences[1], sequences[0]);
});

test('native marker tracking changes both measured and painted advances, including negative spacing and scaled glyphs', async()=>{
 const r=await renderer();
 for(const features of [undefined,'ss02=1'])for(const vertical of [0,1]){
  const pr=r.pr(features);pr.VertAlign=vertical;pr.Spacing=0;
  const original=r.number.Measure(r.context,0,[1234],pr,null).Width;
  for(const spacing of [-.4,0,.7]){
   pr.Spacing=spacing;r.paints.length=0;
   const measured=r.number.Measure(r.context,0,[1234],pr,null).Width;
   r.number.Draw(17,10,r.context,0,[1234],pr,null,false);
   const last=r.paints.at(-1),advance=last.dx ?? r.context.MeasureCode(last.legacy).Width;
   assert.ok(Math.abs(measured-original-5*spacing)<1e-8,'one authored spacing per numeric glyph, not scaled with superscript');
   assert.ok(Math.abs(measured-(last.x+advance+spacing-17))<1e-8,'Draw and Measure must consume the same tracking');
  }
 }
});

test('tracking on a marker preserves explicit ligatures and applies spacing once per native formed cluster',async()=>{
 const r=await renderer(),pr=r.pr('liga=1');
 r.number.GetLvl=()=>({GetLvlText:()=>Array.from('ffi',Value=>({Type:1,Value})),IsLegalStyle:()=>false});
 pr.Spacing=0;const natural=r.number.Measure(r.context,0,[],pr,null).Width;
 r.paints.length=0;r.number.Draw(0,0,r.context,0,[],pr,null,false);const count=r.paints.length;assert.ok(count<3,'font fixture must actually form a ligature');
 pr.Spacing=.5;const measured=r.number.Measure(r.context,0,[],pr,null).Width;
 r.paints.length=0;r.number.Draw(0,0,r.context,0,[],pr,null,false);
 assert.equal(pr.FontFeatures,'liga=1');assert.equal(r.paints.length,count);assert.ok(Math.abs(measured-natural-count*.5)<1e-8);
});

test('the native RTL marker path retains bidi while applying the same tracking to draw and measure',async()=>{
 const r=await renderer(),pr=r.pr('ss02=1');r.number.GetLvl=()=>({GetLvlText:()=>Array.from('(אב)',Value=>({Type:1,Value})),IsLegalStyle:()=>false});
 pr.Spacing=0;const natural=r.number.Measure(r.context,0,[],pr,null).Width;
 pr.Spacing=.6;const measured=r.number.Measure(r.context,0,[],pr,null).Width;r.paints.length=0;r.number.Draw(0,0,r.context,0,[],pr,null,true);
 assert.ok(Math.abs(measured-natural-4*.6)<1e-8);assert.equal(r.paints.length,4);assert.ok(r.paints.every(p=>p.legacy!==undefined),'RTL must keep native bidi rendering');
 const last=r.paints.at(-1);assert.ok(Math.abs(measured-(last.x+r.context.MeasureCode(last.legacy).Width+.6))<1e-8);
});

});
