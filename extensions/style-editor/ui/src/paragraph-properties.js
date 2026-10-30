export const pointToMM = 25.4 / 72;
export const mmToPoints = value => Number((value / pointToMM).toPrecision(14));
// Same-origin ONLYOFFICE 10.0 preference used by its native paragraph settings.
// Reading presentation units never writes document properties or preferences.
export function generalMeasurementUnit(host) {
  const metric = host?.Common?.Utils?.Metric;
  const current = metric?.getCurrentMetric?.();
  if (current == null) return 'pt';
  return ['cm', 'pt', 'inch'].find(unit => current === metric?.c_MetricUnits?.[unit]) || 'pt';
}
const pointsPerUnit = unit => unit === 'cm' ? 72 / 2.54 : unit === 'inch' ? 72 : 1;
export function spacingDelta(side, amount, unit) {
  return unit === 'lines'
    ? { ['Spacing.' + side + 'Lines']: Math.round(amount * 100), ...(amount === 0 ? { ['Spacing.' + side]: 0 } : {}) }
    : { ['Spacing.' + side]: unit === 'cm' ? amount * 10 : unit === 'inch' ? amount * 25.4 : amount * pointToMM, ['Spacing.' + side + 'Lines']: 0 };
}
export function spacingInUnit(values, side, unit) {
  const lines = values['Spacing.' + side + 'Lines'];
  const points = lines ? lines * 12 / 100 : mmToPoints(values['Spacing.' + side] ?? 0);
  return Number((points / (unit === 'lines' ? 12 : pointsPerUnit(unit))).toPrecision(14));
}
