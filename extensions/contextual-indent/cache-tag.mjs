import { createHash } from 'node:crypto';

export function revisionForEngine(state) {
  if (state?.installing) throw new Error('A instalação do motor precisa ser recuperada antes do uso.');
  if (!state?.enabled) return 'stock-10.0.0-169';
  const names = ['sdk-all.js', 'sdk-all-min.js'];
  if (state.version !== '10.0.0-169' || names.some(name => !/^[a-f0-9]{64}$/.test(state.built?.[name] || ''))) {
    throw new Error('Revisão do motor contextual inválida ou incompatível.');
  }
  const identities = names.map(name => state.built[name]);
  if (state.fontFeaturesRevision !== undefined) {
    if (!/^[a-f0-9]{64}$/.test(state.fontFeaturesRevision)) throw Error('Revisão tipográfica inválida.');
    identities.push(state.fontFeaturesRevision);
  }
  return createHash('sha256').update(identities.join(':')).digest('hex');
}

export function nativeCacheTag(state) {
  if (!state) return '';
  const revision = revisionForEngine(state);
  return state.enabled ? `_native_${revision.slice(0, 16)}`
    : `_stock_${createHash('sha256').update(revision).digest('hex').slice(0, 16)}`;
}
