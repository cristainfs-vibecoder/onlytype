import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { desktopFontFeatures, parseFontFeatures } from '../extensions/style-editor/ui/src/desktop-font-features.js';

// Minimal sfnt: GSUB with liga + ss01 (named by FeatureParams), GPOS with kern, and a Windows name record.
function font() {
  const bytes = [];
  const u16 = v => bytes.push(v >> 8 & 255, v & 255), u32 = v => { u16(v >>> 16); u16(v & 65535); }, tag = t => [...t].forEach(c => bytes.push(c.charCodeAt(0)));
  const gsub = 60, gpos = 100, name = 130;
  u32(0x10000); u16(3); u16(0); u16(0); u16(0);
  for (const [t, at] of [['GSUB', gsub], ['GPOS', gpos], ['name', name]]) { tag(t); u32(0); u32(at); u32(20); }
  while (bytes.length < gsub) bytes.push(0);
  u32(0x10000); u16(0); u16(10); u16(0); // GSUB header, FeatureList at +10
  u16(2); tag('liga'); u16(14); tag('ss01'); u16(18); // list
  u16(0); u16(0); // liga feature table
  u16(4); u16(0); u16(0); u16(256); // ss01: params at +4 -> version 0, UINameID 256
  while (bytes.length < gpos) bytes.push(0);
  u32(0x10000); u16(0); u16(10); u16(0);
  u16(1); tag('kern'); u16(8); u16(0); u16(0);
  while (bytes.length < name) bytes.push(0);
  u16(0); u16(1); u16(18); u16(3); u16(1); u16(0x409); u16(256); u16(6); u16(0);
  for (const c of 'Alt') u16(c.charCodeAt(0));
  return new Uint8Array(bytes);
}

test('lê as tags OpenType e o nome do conjunto estilístico da própria fonte', () => {
  assert.deepEqual(parseFontFeatures(font()), [
    { tag: 'kern', name: 'kern', tables: ['GPOS'], options: [] },
    { tag: 'liga', name: 'liga', tables: ['GSUB'], options: [] },
    { tag: 'ss01', name: 'Alt', tables: ['GSUB'], options: [] },
  ]);
});

test('acha a segunda face de uma coleção TTC', () => {
  const single = font(), header = 12 + 8;
  const ttc = new Uint8Array(header + single.length * 2);
  const view = new DataView(ttc.buffer);
  ttc.set([0x74, 0x74, 0x63, 0x66]); view.setUint32(4, 0x10000); view.setUint32(8, 2);
  view.setUint32(12, 0xffff); view.setUint32(16, header + single.length);
  ttc.set(single, header + single.length);
  const copy = new DataView(ttc.buffer, header + single.length);
  for (let index = 0; index < 3; index++) copy.setUint32(12 + index * 16 + 8, copy.getUint32(12 + index * 16 + 8) + header + single.length);
  // Offsets inside GSUB/GPOS/name are relative to each table, so only the directory moves.
  assert.deepEqual(parseFontFeatures(ttc, 1).map(feature => feature.tag), ['kern', 'liga', 'ss01']);
});

test('usa a face que o SDK escolhe, lê o arquivo uma vez e não deixa o global para trás', () => {
  const bytes = font(), base64 = Buffer.from(bytes).toString('base64');
  let reads = 0, style = null;
  const editor = {
    AscFonts: {
      g_map_font_index: { Teste: 0 },
      g_font_infos: [{ GetNeedInfo: value => { style = value; return { index: 1, faceIndex: 0 }; } }],
      g_font_files: [{ Id: '/r.ttf', stream_index: -1 }, { Id: '/b.ttf', stream_index: -1 }],
      g_fonts_streams: [],
      CreateFontData4: text => ({ data: new Uint8Array(Buffer.from(text, 'base64')) }),
    },
    AscDesktopEditor: { LoadFontBase64(id) { reads++; editor[id] = base64; } },
  };
  const first = desktopFontFeatures(editor, 'Teste', true, true);
  desktopFontFeatures(editor, 'Teste', true, true);
  assert.equal(style, 3);
  assert.equal(reads, 1);
  assert.equal('/b.ttf' in editor, false);
  assert.deepEqual(first.features.map(feature => feature.tag), ['kern', 'liga', 'ss01']);
  assert.throws(() => desktopFontFeatures(editor, 'Outra', false, false), /não está instalada/);
});

test('lê o arquivo de novo quando o fluxo carregado pelo motor não serve', () => {
  const bytes = font(), base64 = Buffer.from(bytes).toString('base64');
  let reads = 0;
  const editor = {
    AscFonts: {
      g_map_font_index: { Carregada: 0 },
      g_font_infos: [{ GetNeedInfo: () => ({ index: 0, faceIndex: 0 }) }],
      g_font_files: [{ Id: '/c.ttf', stream_index: 0 }],
      g_fonts_streams: [{ data: new Uint8Array(64), size: 64 }],
      CreateFontData4: text => ({ data: new Uint8Array(Buffer.from(text, 'base64')) }),
    },
    AscDesktopEditor: { LoadFontBase64(id) { reads++; editor[id] = base64; } },
  };
  assert.deepEqual(desktopFontFeatures(editor, 'Carregada', false, false).features.map(feature => feature.tag), ['kern', 'liga', 'ss01']);
  assert.equal(reads, 1);
});
