export const balanceLinesDefaults = { enabled: false, shape: 0, avoidShort: true, maxLines: 6 };

export function decodeBalanceLines(value) {
  if (!Number.isSafeInteger(value) || value < 100000 || value >= 120000) return null;
  const enabled = Math.floor(value / 10000) % 10, shape = Math.floor(value / 1000) % 10;
  const avoid = Math.floor(value / 100) % 10, maxLines = value % 100;
  if (enabled > 1 || shape > 2 || avoid > 1 || maxLines < 2 || maxLines > 10) return null;
  return { enabled: Boolean(enabled), shape, avoidShort: Boolean(avoid), maxLines };
}

export function balanceLinesProfile(value) {
  return decodeBalanceLines(value) || { ...balanceLinesDefaults };
}

export function encodeBalanceLines(profile) {
  if (!profile || typeof profile.enabled !== 'boolean' || typeof profile.avoidShort !== 'boolean'
    || !Number.isInteger(profile.shape) || profile.shape < 0 || profile.shape > 2
    || !Number.isInteger(profile.maxLines) || profile.maxLines < 2 || profile.maxLines > 10) return null;
  return 100000 + Number(profile.enabled) * 10000 + profile.shape * 1000 + Number(profile.avoidShort) * 100 + profile.maxLines;
}

export function balanceLinesUnavailable(values) {
  if (values.Bidi) return '';
  if (!Number.isInteger(values.OutlineLvl) || values.OutlineLvl < 0 || values.OutlineLvl > 8)
    return 'Disponível em estilos com Nível estrutural (Parágrafo → Estrutura).';
  if (values.Jc === 3)
    return 'Indisponível no alinhamento Justificado. Use Otimizar quebras de linha.';
  return '';
}

export function balanceLinesAvailable(values) {
  return 'BalanceLines' in values && !values.Bidi && [0, 1, 2].includes(values.Jc) && !balanceLinesUnavailable(values);
}
