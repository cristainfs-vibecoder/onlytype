/* Origem: SuperDoc/src/lib/numeric-step.js; cópia local para o ONLYOFFICE. */
/* Origem: Quill/src/lib/numeric-step.js; cópia local do SuperDoc. */
export function getPointStep(kind = "default") {
  if (kind === "fontSize" || kind === "markerFontSize") return 0.5;
  if (kind === "letterSpacing") return 0.1;
  return 1;
}

export function getSteppedValue({ value, direction, step, min, max, snapToStep = false }) {
  const precision = Math.max(
    String(value).split(".")[1]?.length || 0,
    String(step).split(".")[1]?.length || 0,
  );
  const next = snapToStep && step > 0
    ? (direction > 0 ? Math.floor(value / step + 1e-10) + 1 : Math.ceil(value / step - 1e-10) - 1) * step
    : value + (direction * step);
  const candidate = Number(next.toFixed(precision));
  const crossesZero = min <= 0
    && max >= 0
    && value !== 0
    && ((value > 0 && candidate < 0) || (value < 0 && candidate > 0));

  return Math.min(max, Math.max(min, crossesZero ? 0 : candidate));
}
