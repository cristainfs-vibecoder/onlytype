import { translateError, t } from './shared/i18n/index.js';
// Same-origin bridge pinned to SDK 10.0.0-169. Reads must not enter a BuilderScript
// action: its before-eval hook locks the native style panel even for read-only code.
export function readStyleData(host, command, scope = {}) {
  const api = host.AscBuilder?.Word?.Api;
  if (!api?.GetDocument) throw Error(t('errors.nativeStyleRead'));
  const value = command(api, scope);
  const result = typeof value === 'string' ? JSON.parse(value) : value;
  if (!result || result.error) throw Error(translateError(result, 'errors.noStylesReturned'));
  if (Array.isArray(result.lists)) result.lists = result.lists.map((list, index) => ({ ...list, name: list.name || t('editor.numbering.listNumber', [index + 1]) }));
  return result;
}
