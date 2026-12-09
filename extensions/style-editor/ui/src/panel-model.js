import { t } from './shared/i18n/index.js';
import { previewCounter } from './preview-counter.js';

function channelLuminance(value) {
  const channel = value / 255;
  return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
}

// Presentation only: keep the full catalog for reconciliation and drag ordering.
export function filterPanelStyles(styles, mode = 'all', usage = {}) {
  const used = usage instanceof Set ? usage : new Set(usage.used || []);
  return styles.filter(style => style.hidden !== true && (mode === 'used' ? used.has(style.id) : mode === 'document' ? style.custom === true : true));
}

export function panelStyles(data) {
  const lightCardLuminance = channelLuminance(245);
  const darkThemeCardLuminance = channelLuminance(224);
  const catalog = new Map(data.styles.map(style => [style.id, style]));
  const resolved = new Map();
  const resolve = (style, visited = new Set()) => {
    if (resolved.has(style.id)) return resolved.get(style.id);
    if (visited.has(style.id)) throw Error(t('errors.styleCycle'));
    visited.add(style.id);
    const parent = catalog.get(style.base);
    const base = parent ? resolve(parent, visited) : data.defaults;
    const text = { ...base.text, ...style.text, rFonts: { ...base.text?.rFonts, ...style.text?.rFonts } };
    const listIndent = style.numbering?.levels[style.numbering.level]?.paragraph?.ind;
    const paragraph = { ...base.paragraph, ...style.paragraph, ind: { ...base.paragraph?.ind, ...listIndent, ...style.paragraph?.ind } };
    const definedText = { ...(parent ? base.definedText : {}), ...style.text };
    const value = { text, paragraph, definedText, numbering: style.numbering || base.numbering };
    resolved.set(style.id, value);
    return value;
  };
  return data.styles.map(style => {
    const effective = resolve(style);
    const text = effective.text;
    const paragraph = effective.paragraph;
    const color = text.color;
    let rgb = color && !color.auto && [color.r, color.g, color.b].every(Number.isFinite) ? '#' + [color.r, color.g, color.b].map(value => value.toString(16).padStart(2, '0')).join('') : null;
    let previewSurface = 'dark';
    if (rgb) {
      const luminance = .2126 * channelLuminance(color.r) + .7152 * channelLuminance(color.g) + .0722 * channelLuminance(color.b);
      const contrast = (Math.max(lightCardLuminance, luminance) + .05) / (Math.min(lightCardLuminance, luminance) + .05);
      const darkThemeContrast = (Math.max(darkThemeCardLuminance, luminance) + .05) / (Math.min(darkThemeCardLuminance, luminance) + .05);
      if (darkThemeContrast >= 3) previewSurface = 'light';
      if (contrast < 3) rgb = null;
    }
    const numbering = effective.numbering;
    const level = numbering?.levels[numbering.level];
    const marker = level ? (level.listText || '').replace(/%(\d)/g, (match, index) => {
      const source = numbering.levels[Number(index) - 1];
      return source ? previewCounter(source.listStart, source.listFormat) : '';
    }) : '';
    return { ...style, marker, previewSurface, fontSizeInherited: style.type === 'character' && effective.definedText.sz == null, outlineLevel: style.type === 'paragraph' && Number.isInteger(paragraph.outlineLvl) && paragraph.outlineLvl >= 0 && paragraph.outlineLvl <= 8 ? paragraph.outlineLvl + 1 : null, font: {
      fontFamily: text.fontFamily || (typeof text.rFonts?.ascii === 'string' ? text.rFonts.ascii : text.rFonts?.ascii?.name) || (typeof text.rFonts?.hAnsi === 'string' ? text.rFonts.hAnsi : text.rFonts?.hAnsi?.name) || 'Arial', fontSize: (text.sz || 24) / 2,
      bold: Boolean(text.b), italic: Boolean(text.i), underline: Boolean(text.u),
      strike: Boolean(text.strike || text.dstrike), doubleStrike: Boolean(text.dstrike), caps: Boolean(text.caps), smallCaps: Boolean(text.smallCaps),
      color: rgb, tracking: (text.spacing || 0) / 20, position: (text.position || 0) / 2,
    }, paragraph: { left: (paragraph.ind?.left ?? level?.paragraph?.ind?.left ?? 0) / 20, right: (paragraph.ind?.right ?? level?.paragraph?.ind?.right ?? 0) / 20, firstLine: (paragraph.ind?.firstLine ?? level?.paragraph?.ind?.firstLine ?? 0) / 20, alignment: paragraph.jc || 'left' } };
  });
}
