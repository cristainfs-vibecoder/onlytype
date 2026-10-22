// Same-origin bridge pinned to SDK 10.0.0-169. Reads must not enter a BuilderScript
// action: its before-eval hook locks the native style panel even for read-only code.
export function readStyleData(host, command, scope = {}) {
  const api = host.AscBuilder?.Word?.Api;
  if (!api?.GetDocument) throw Error('A consulta nativa de estilos não está disponível.');
  const value = command(api, scope);
  const result = typeof value === 'string' ? JSON.parse(value) : value;
  if (!result || result.error) throw Error(result?.error || 'O editor não retornou os estilos.');
  return result;
}
