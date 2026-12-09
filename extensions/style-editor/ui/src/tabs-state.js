import { t } from './shared/i18n/index.js';
const same = (first, second) => Math.abs(first - second) < .001;
const at = (rows, position) => rows?.find(row => same(row.position, position));

export function tabState(snapshot, changes = []) {
  if (!snapshot) return null;
  const initialFrom = position => at(snapshot.values, position)?.position;
  let own = snapshot.own?.map(row => ({ ...row, nativeFrom: initialFrom(row.position) }));
  const compile = () => {
    const rows = snapshot.inherited.map(row => ({ ...row, nativeFrom: initialFrom(row.position) }));
    for (const row of own || []) {
      const index = rows.findIndex(item => same(item.position, row.position));
      if (index >= 0) rows.splice(index, 1);
      if (row.alignment !== snapshot.types.Clear) rows.push({ ...row, source: { kind: 'self' } });
    }
    return rows.sort((a, b) => a.position - b.position);
  };
  for (const operation of changes) {
    if (operation.action === 'inheritAll') { own = undefined; continue; }
    const source = at(snapshot.values, operation.from ?? operation.position) || at(compile(), operation.from ?? operation.position);
    own = (own || []).filter(row => !same(row.position, operation.position));
    if (operation.action === 'clear') own.push({ position: operation.position, alignment: snapshot.types.Clear, leader: snapshot.leaders.None });
    else if (operation.action === 'set') own.push({ position: operation.position, alignment: operation.alignment ? snapshot.types[operation.alignment] : source?.alignment ?? snapshot.types.Left, leader: operation.leader ? snapshot.leaders[operation.leader] : source?.leader ?? snapshot.leaders.None, nativeFrom: operation.from ?? source?.nativeFrom });
  }
  return { values: compile(), own, removed: (own || []).filter(row => row.alignment === snapshot.types.Clear).sort((a, b) => a.position - b.position) };
}

export function editTabChanges(snapshot, changes, previous, next) {
  const from = previous?.nativeFrom;
  let result = changes.filter(operation => !(operation.action === 'set' && (from !== undefined ? same(operation.from ?? operation.position, from) : previous && same(operation.position, previous.position))));
  if (from !== undefined) {
    result = result.filter(operation => operation.position === undefined || !same(operation.position, from));
    if (!same(from, next.position)) result.push({ action: 'clear', position: from });
  } else if (previous && !same(previous.position, next.position) && at(snapshot.inherited, previous.position)) result.push({ action: 'clear', position: previous.position });
  const alignment = Object.keys(snapshot.types).find(key => snapshot.types[key] === next.alignment);
  const leader = Object.keys(snapshot.leaders).find(key => snapshot.leaders[key] === next.leader);
  result.push({ action: 'set', position: next.position, ...(from !== undefined ? { from } : {}), alignment, leader });
  return result;
}

export function removeTabChanges(snapshot, changes, row) {
  const result = changes.filter(operation => operation.position === undefined || !same(operation.position, row.position));
  if (row.nativeFrom !== undefined || at(snapshot.inherited, row.position) || at(snapshot.values, row.position)) result.push({ action: 'clear', position: row.position });
  return result;
}

export function inheritTabChanges(changes, row) {
  const position = typeof row === 'number' ? row : row.position;
  const from = typeof row === 'number' ? changes.find(operation => operation.action === 'set' && same(operation.position, position))?.from : row.nativeFrom;
  const positions = from !== undefined && !same(from, position) ? [position, from] : [position];
  return [...changes.filter(operation => operation.position === undefined || !positions.some(value => same(operation.position, value))), ...positions.map(value => ({ action: 'inherit', position: value }))];
}
import { pointToMM } from './paragraph-properties.js';


export function prepareTabForm(snapshot, changes = [], form) {
  if (!form.pending) return null;
  const editor = form.editor;
  if (!snapshot || !Number.isFinite(editor.position) || editor.position < 0 || editor.position > 1584) throw Error(t('errors.tabPosition'));
  const state = tabState(snapshot, changes), position = editor.position * pointToMM;
  const previous = state.values.find(row => row.position === form.position);
  if (state.values.some(row => same(row.position, position) && row !== previous)) throw Error(t('errors.tabExists'));
  return editTabChanges(snapshot, changes, previous, { position, alignment: snapshot.types[editor.alignment], leader: snapshot.leaders[editor.leader] });
}
