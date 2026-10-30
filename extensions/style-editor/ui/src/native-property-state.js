// The only mutable state is the uncommitted delta. Snapshots remain read-only;
// the native engine supplies the next snapshot after Apply or reopening.
export function nativePropertyState(snapshot, delta = {}) {
  if (!snapshot) return null;
  const values = { ...snapshot.values }, sources = { ...snapshot.sources };
  for (const [path, value] of Object.entries(delta)) {
    values[path] = value === null ? snapshot.inherited[path] : value;
    sources[path] = value === null ? snapshot.inheritedSources[path] : { kind: 'self' };
    if (value?.theme) values[path] = { ...value, resolved: snapshot.themeFonts[value.theme] };
  }
  return { ...snapshot, values, sources };
}
