// Desktop Editors has no local bridge: read GSUB/GPOS FeatureList tags from the font bytes the editor already resolves.
const tag = (data, at) => String.fromCharCode(data[at], data[at + 1], data[at + 2], data[at + 3]);

const cache = new Map();

// Same face the engine renders: the SDK's name substitution and per-style fallback (Regular 0, Bold 1, Italic 2, Bold Italic 3).
function fontFace(fonts, family, bold, italic) {
  const resolved = fonts?.g_fontApplication?.GetFontInfoName?.(family) || family;
  const info = fonts?.g_font_infos?.[fonts.g_map_font_index?.[resolved]];
  if (!info) throw Error('A família de fonte não está instalada.');
  const { index, faceIndex } = info.GetNeedInfo((bold ? 1 : 0) | (italic ? 2 : 0));
  const file = fonts.g_font_files[index];
  if (!file) throw Error('O arquivo desta fonte não está disponível.');
  return { file, face: faceIndex || 0 };
}

function fontBytes(editor, file) {
  const loaded = file.stream_index >= 0 ? editor.AscFonts.g_fonts_streams[file.stream_index] : null;
  if (loaded?.data) return loaded.data;
  editor.AscDesktopEditor.LoadFontBase64(file.Id);
  try {
    if (typeof editor[file.Id] !== 'string') throw Error('O arquivo desta fonte não pôde ser lido.');
    return editor.AscFonts.CreateFontData4(editor[file.Id]).data;
  } finally { delete editor[file.Id]; }
}

export function parseFontFeatures(data, face = 0) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const u16 = at => view.getUint16(at), u32 = at => view.getUint32(at);
  const start = tag(data, 0) === 'ttcf' ? u32(12 + 4 * face) : 0;
  const tables = {};
  for (let index = 0, count = u16(start + 4); index < count; index++) {
    const record = start + 12 + index * 16;
    tables[tag(data, record)] = u32(record + 8);
  }
  const nameOf = id => {
    const table = tables.name;
    if (table == null) return null;
    const strings = table + u16(table + 4);
    let found = null;
    for (let index = 0, count = u16(table + 2); index < count; index++) {
      const record = table + 6 + index * 12;
      if (u16(record) !== 3 || u16(record + 6) !== id) continue;
      const offset = strings + u16(record + 10), length = u16(record + 8);
      const text = String.fromCharCode(...Array.from({ length: length / 2 }, (_, i) => u16(offset + i * 2)));
      if (u16(record + 4) === 0x409) return text;
      found ??= text;
    }
    return found;
  };
  const features = new Map();
  for (const table of ['GSUB', 'GPOS']) {
    if (tables[table] == null) continue;
    const list = tables[table] + u16(tables[table] + 6);
    for (let index = 0, count = u16(list); index < count; index++) {
      const record = list + 2 + index * 6, name = tag(data, record);
      if (!/^[a-zA-Z0-9]{4}$/.test(name)) continue;
      const feature = features.get(name) || { tag: name, name, tables: [], options: [] };
      if (!feature.tables.includes(table)) feature.tables.push(table);
      const featureTable = list + u16(record + 4), params = u16(featureTable);
      if (table === 'GSUB' && params && /^ss\d\d$/.test(name) && feature.name === name) feature.name = nameOf(u16(featureTable + params + 2)) || name;
      features.set(name, feature);
    }
  }
  return [...features.values()].sort((a, b) => a.tag < b.tag ? -1 : 1);
}

export function desktopFontFeatures(editor, family, bold, italic) {
  const { file, face } = fontFace(editor.AscFonts, family, bold, italic), key = file.Id + '#' + face;
  if (!cache.has(key)) {
    const data = fontBytes(editor, file);
    try { cache.set(key, parseFontFeatures(data, face)); }
    catch { throw Error('Não foi possível ler as tabelas OpenType desta fonte.'); }
  }
  return { family, bold, italic, features: cache.get(key) };
}
