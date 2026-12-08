export const sdkPatches = [
  'contextual-indent/sdkjs.patch', 'contextual-indent/spacing.patch',
  'font-features/sdkjs.patch', 'font-features/numbering.patch', 'style-editor/sdkjs.patch',
  'notes/sdkjs.patch', 'hyphenation/sdkjs.patch', 'grid/sdkjs.patch',
  'paragraph-composer/sdkjs.patch', 'paragraph-composer/last-line-sdkjs.patch',
  'paragraph-composer/percentages-sdkjs.patch', 'paragraph-composer/style-thumbnails-sdkjs.patch',
  'paragraph-composer/width-sdkjs.patch', 'paragraph-composer/balance-sdkjs.patch', 'vertical-scroll/sdkjs.patch',
  'viewport-render/sdkjs.patch', 'viewport-render/glyph-canvas-sdkjs.patch',
  'font-features/desktop-shaper.patch', 'agent-editor/desktop-builder-sdkjs.patch',
];
export const sdkCompanions = ['contextual-indent/spacing.js', 'paragraph-composer/engine.js', 'paragraph-composer/last-line.js', 'paragraph-composer/optical.js', 'font-features/assets/shaper.js', 'font-features/desktop-runtime.mjs', 'wheel-zoom/patch.mjs', 'wheel-zoom/assets.mjs', 'wheel-zoom/DocumentHolder.original.js.gz'];
export const isDesktopPatch = name => name === 'font-features/desktop-shaper.patch' || name === 'agent-editor/desktop-builder-sdkjs.patch';
