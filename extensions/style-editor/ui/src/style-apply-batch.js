import { translateError, t } from './shared/i18n/index.js';
import { prepareStyleOrganization, withStyleOrganization } from './panel-organization-storage.js';

export function assertStyleWritable(api, scope) {
  const document = api.GetDocument();
  // ApiDocument has no CanEdit in 10.0.0-169; ask the logic document it wraps.
  if (!document.Document.CanEdit()) throw Error(t('errors.editStylesDenied'));
  if (!scope.styleCreate) {
    const style = document.GetStyle(scope.styleName);
    if (!style || style.GetName() !== scope.styleName) throw Error(t('errors.styleNotFound', [scope.styleName]));
  }
}

// A list written earlier in the batch changed its definition. Later drafts hold
// per-level deltas, so they are rebased on the list as it is now.
export function rebaseNumbering(api, scope, written, readNumbering) {
  const numbering = scope.styleChanges?.numbering;
  if (!numbering?.id || numbering.create || numbering.remove || !written.has(numbering.id)) return scope;
  const value = readNumbering(api, { styleName: scope.styleName, id: numbering.id });
  const list = (typeof value === 'string' ? JSON.parse(value) : value)?.lists?.find(item => item.id === numbering.id);
  return list ? { ...scope, styleChanges: { ...scope.styleChanges, numbering: { ...numbering, baseline: list.definition } } } : scope;
}

export function writeStyleBatch(api, batch, writeStyle, prepare = prepareStyleOrganization, readNumbering = globalThis.readNumbering, written = new Set()) {
  const results = [];
  for (const { name, scope } of batch) {
    try {
      assertStyleWritable(api, scope);
      const value = writeStyle(api, withStyleOrganization(api, rebaseNumbering(api, scope, written, readNumbering), prepare).scope, true);
      const result = typeof value === 'string' ? JSON.parse(value) : value;
      if (!result?.saved || result.error) throw Error(translateError(result, 'errors.changeUnconfirmed'));
      if (scope.styleChanges?.numbering?.id) written.add(scope.styleChanges.numbering.id);
      results.push({ name, ok: true, appliedName: result.name || name });
    } catch (error) { results.push({ name, ok: false, error: error.message }); }
  }
  return { results };
}
