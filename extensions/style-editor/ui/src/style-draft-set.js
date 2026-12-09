import { t } from './shared/i18n/index.js';
export const switchBlocked = ({ creating, newList, markerFontOpen }) => Boolean(creating || newList || markerFontOpen);

export function stashEntry(map, name, entry) {
  if (Object.keys(entry.draft).length) map.set(name, entry);
  else map.delete(name);
}

export function pendingStyleNames(map, current, dirty, catalog) {
  const names = new Set([...map.keys(), ...(dirty ? [current] : [])]);
  return [...catalog.map(item => item.name).filter(name => names.delete(name)), ...names];
}

export function orderForApply(entries, catalog) {
  const byId = new Map(catalog.map(item => [item.id, item]));
  const byName = new Map(catalog.map(item => [item.name, item]));
  const pending = new Map(entries.map(entry => [entry.snapshot.id, entry]));
  const dependencies = entry => {
    const ids = new Set(), seen = new Set([entry.snapshot.id]);
    let item = byName.get(entry.snapshot.name);
    while (item && byId.has(item.base) && !seen.has(item.base)) {
      seen.add(item.base); if (pending.has(item.base)) ids.add(item.base); item = byId.get(item.base);
    }
    return ids;
  };
  const rank = new Map(catalog.map((item, index) => [item.name, index]));
  const rest = [...entries].sort((a, b) => (rank.get(a.snapshot.name) ?? catalog.length) - (rank.get(b.snapshot.name) ?? catalog.length));
  const ordered = [], done = new Set();
  const parents = new Map(rest.map(entry => [entry, dependencies(entry)]));
  while (rest.length) {
    const ready = rest.findIndex(entry => [...parents.get(entry)].every(id => done.has(id)));
    const [entry] = rest.splice(ready < 0 ? 0 : ready, 1);
    ordered.push(entry); done.add(entry.snapshot.id);
  }
  return ordered;
}

export function applyResults(entries, results) {
  const byName = new Map(results.map(result => [result.name, result]));
  const remaining = [], applied = [], messages = [];
  for (const entry of entries) {
    const result = byName.get(entry.snapshot.name);
    if (result?.ok) applied.push({ ...entry, appliedName: result.appliedName || entry.snapshot.name });
    else {
      remaining.push(entry);
      messages.push(t('errors.applyNamedStyle', [entry.snapshot.name, result?.error || t('errors.changeUnconfirmed')]));
    }
  }
  return { remaining, applied, message: messages.join(' · ') };
}
