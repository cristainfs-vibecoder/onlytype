import { prepareStyleOrganization, withStyleOrganization } from './panel-organization-storage.js';

// A list written earlier in the batch changed its definition. Later drafts hold
// per-level deltas, so they are rebased on the list as it is now.
function rebaseNumbering(api, scope, written, readNumbering) {
  const numbering = scope.styleChanges?.numbering;
  if (!numbering?.id || numbering.create || numbering.remove || !written.has(numbering.id)) return scope;
  const value = readNumbering(api, { styleName: scope.styleName });
  const list = (typeof value === 'string' ? JSON.parse(value) : value)?.lists?.find(item => item.id === numbering.id);
  return list ? { ...scope, styleChanges: { ...scope.styleChanges, numbering: { ...numbering, baseline: list.definition } } } : scope;
}

export function writeStyleBatch(api, batch, writeStyle, prepare = prepareStyleOrganization, readNumbering = globalThis.readNumbering, written = new Set()) {
  const results = [];
  for (const { name, scope } of batch) {
    try {
      const value = writeStyle(api, withStyleOrganization(api, rebaseNumbering(api, scope, written, readNumbering), prepare).scope, true);
      const result = typeof value === 'string' ? JSON.parse(value) : value;
      if (!result?.saved || result.error) throw Error(result?.error || 'O editor não confirmou a alteração.');
      if (scope.styleChanges?.numbering?.id) written.add(scope.styleChanges.numbering.id);
      results.push({ name, ok: true, appliedName: result.name || name });
    } catch (error) { results.push({ name, ok: false, error: error.message }); }
  }
  return { results };
}
