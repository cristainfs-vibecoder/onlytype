// Calculated with the catalog, never while the pointer or selection moves.
export function previewSurface(color) {
  if (!/^#[a-f0-9]{6}$/i.test(color || '')) return {};
  const rgb = color.slice(1).match(/../g).map(value => parseInt(value, 16) / 255);
  const linear = rgb.map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  const luminance = linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
  const light = 1.05 / (luminance + .05) >= (luminance + .05) / .05;
  return { '--sp-preview-bg': light ? '#ffffff' : '#000000', '--sp-preview-options': light ? '#555555' : '#bdbdbd', '--sp-preview-hover': light ? '#e8e8e8' : '#333333', '--sp-preview-selection': light ? '#446b9c' : '#b5d8ff' };
}
