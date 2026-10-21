/* Origem: SuperDoc/src/lib/colors.js; cópia local para o ONLYOFFICE. */
/* Origem: Quill/src/lib/colors.js; cópia local do SuperDoc. */
export function normalizeHex(value) {
  const hex = String(value ?? "").trim().replace(/^#/, "");
  if (/^[\da-f]{3}$/i.test(hex)) return `#${[...hex].map((c) => c + c).join("").toLowerCase()}`;
  return /^[\da-f]{6}$/i.test(hex) ? `#${hex.toLowerCase()}` : null;
}
export function hexToRgb(hex) {
  const color = normalizeHex(hex) || "#000000";
  return [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16));
}
export function rgbToHex(rgb) {
  return `#${rgb.map((value) => Math.round(Math.max(0, Math.min(255, value))).toString(16).padStart(2, "0")).join("")}`;
}
export function hexToHsv(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
  const h = !delta ? 0 : max === r ? ((g - b) / delta + 6) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return { h: h * 60, s: max ? delta / max : 0, v: max };
}
export function hsvToHex({ h, s, v }) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255;
  };
  return rgbToHex([f(5), f(3), f(1)]);
}
export function addRecentColor(colors, color) {
  const next = normalizeHex(color);
  return [...new Set([next, ...colors.map(normalizeHex)].filter(Boolean))].slice(0, 6);
}
