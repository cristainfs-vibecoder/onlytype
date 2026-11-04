export function mergedCells(node) {
  if (!node || typeof node !== 'object') return false;
  return Object.entries(node).some(([key,value]) =>
    key.toLowerCase() === 'gridspan' && value > 1 ||
    key.toLowerCase() === 'vmerge' && value !== undefined && value !== null && !['none','restart',1].includes(value) || mergedCells(value));
}
