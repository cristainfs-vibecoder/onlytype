import { t, getUILanguage } from './shared/i18n/index.js';
import { filterPanelStyles } from './panel-model.js';

const groups = [['headings', t('panel.groups.headings')], ['body', t('panel.groups.body')], ['quotes', t('panel.groups.quotes')], ['notes', t('panel.groups.notes')], ['toc', t('panel.groups.toc')], ['characters', t('editor.character')], ['other', t('panel.groups.other')]];
export const organizationLimit = 262144;
const collator = new Intl.Collator(getUILanguage(), { numeric: true, sensitivity: 'base' });
export const normalizeName = value => String(value).normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase(getUILanguage()).trim();
// Runtime SDK ids change on reopening. Names and types also survive copies and documents created from a DOTX.
export const styleKey = style => JSON.stringify([style.type, style.name]);
export const defaultOrganization = () => ({ version: 1, view: 'groups', sort: 'az', groupSort: 'structure', groups: groups.map(([id, name]) => ({ id, name })), closed: ['body', 'quotes', 'notes', 'toc', 'characters', 'other'], overrides: {}, orders: {}, next: 1 });

const validMoveKey = key => typeof key === 'string' && key.length > 0 && key.length < 1024;

export function parseOrganization(json) {
  const fallback = defaultOrganization();
  if (!json || json.length > organizationLimit) throw Error(t('errors.invalidOrganization'));
  const data = JSON.parse(json);
  if (![1, 2].includes(data.version) || !Array.isArray(data.groups) || data.groups.length > 30) throw Error(t('errors.invalidOrganization'));
  const valid = data.groups.every(g => g && typeof g.id === 'string' && /^(headings|body|quotes|notes|toc|characters|other|custom-\d+)$/.test(g.id) && typeof g.name === 'string' && g.name.trim().length > 0 && g.name.length <= 60);
  const ids = new Set(data.groups.map(g => g.id));
  if (!valid || ids.size !== data.groups.length || groups.some(([id]) => !ids.has(id))) throw Error(t('errors.invalidOrganization'));
  const moves = Object.fromEntries(Object.entries(data.version === 2 ? data.moves || {} : {}).filter(([id, list]) =>
    (id === '_original' || ids.has(id)) && Array.isArray(list) && list.length <= 5000 && list.every(move =>
      Array.isArray(move) && move.length === 3 && validMoveKey(move[0]) && move.slice(1).every(key => key === null || validMoveKey(key)))));
  return { ...fallback, version: data.version, ...(Object.keys(moves).length ? { moves } : {}), groups: data.groups.map(({ id, name }) => ({ id, name })),
    view: data.view === 'list' ? 'list' : 'groups', sort: ['az', 'za', 'original', 'manual'].includes(data.sort) ? data.sort : 'az', groupSort: data.groupSort === 'manual' ? 'manual' : 'structure',
    closed: Array.isArray(data.closed) ? data.closed.filter(id => ids.has(id)) : fallback.closed,
    overrides: Object.fromEntries(Object.entries(data.overrides || {}).filter(([key, id]) => key.length < 1024 && ids.has(id))),
    orders: Object.fromEntries(Object.entries(data.orders || {}).filter(([id, keys]) => (['_all', '_original'].includes(id) || ids.has(id)) && Array.isArray(keys) && keys.length <= 5000 && keys.every(key => typeof key === 'string' && key.length < 1024))),
    next: Number.isSafeInteger(data.next) && data.next > 0 ? data.next : 1 };
}

export function readOrganization(json) {
  try { return parseOrganization(json); } catch { return defaultOrganization(); }
}

function automaticGroup(style, byId) {
  if (style.type === 'character') return 'characters';
  if (Number.isInteger(style.outlineLevel) && style.outlineLevel >= 1 && style.outlineLevel <= 9) return 'headings';
  const name = normalizeName(style.name);
  if (/^(heading [1-9]|title|subtitle|titulo(?: [1-9])?|subtitulo)$/.test(name)) return 'headings';
  const quote = value => /^(quote|intense quote|citacao|citacao intensa)$/.test(normalizeName(value));
  if (quote(style.name)) return 'quotes';
  const visited = new Set([style.id]);
  for (let base = byId.get(style.base); base && !visited.has(base.id); base = byId.get(base.base)) {
    if (quote(base.name)) return 'quotes';
    visited.add(base.id);
  }
  if (/^(normal|no spacing|list paragraph|sem espacamento|paragrafo de lista)$/.test(name)) return 'body';
  if (/^(header|footer|caption|footnote text|endnote text)$/.test(name)) return 'notes';
  if (/^(toc [1-9]|toc heading|table of figures)$/.test(name)) return 'toc';
  return 'other';
}

function assignedGroup(style, organization, byId) {
  return organization.overrides[styleKey(style)] || automaticGroup(style, byId);
}

function sorted(styles, organization, id) {
  const mode = id === '_all' ? organization.sort : organization.orders[id] ? 'manual' : 'structure';
  const saved = new Map((organization.orders[mode === 'original' ? '_original' : id] || []).map((key, i) => [key, i]));
  const level = style => style.outlineLevel ?? (/^heading [1-9]$/i.test(style.name) ? Number(style.name.at(-1)) : 99);
  const result = styles.map((style, index) => ({ style, index })).sort((a, b) => {
    if (mode === 'original') return (saved.get(styleKey(a.style)) ?? 10000 + a.index) - (saved.get(styleKey(b.style)) ?? 10000 + b.index);
    if (mode === 'manual') return (saved.get(styleKey(a.style)) ?? 10000 + a.index) - (saved.get(styleKey(b.style)) ?? 10000 + b.index);
    const difference = mode === 'structure' ? level(a.style) - level(b.style) : 0;
    return difference || collator.compare(a.style.name, b.style.name) * (mode === 'za' ? -1 : 1) || a.index - b.index;
  }).map(item => item.style);
  const moves = organization.moves?.[mode === 'original' ? '_original' : id];
  if (!moves?.length) return result;
  const byKey = new Map(result.map(style => [styleKey(style), style]));
  const keys = [...byKey.keys()];
  for (const [key, before, after] of moves) moveBetween(keys, key, before, after);
  return keys.map(key => byKey.get(key));
}

function moveBetween(keys, key, before, after) {
  const index = keys.indexOf(key);
  if (index < 0) return;
  const successor = before === key ? -1 : keys.indexOf(before);
  const predecessor = after === key ? -1 : keys.indexOf(after);
  const destination = before === null ? keys.length : successor >= 0 ? successor : predecessor >= 0 ? predecessor + 1 : -1;
  if (destination < 0) return;
  keys.splice(index, 1);
  keys.splice(destination - (destination > index ? 1 : 0), 0, key);
}

export function displayStyles(styles, organization, query, filter = {}) {
  const needle = normalizeName(query);
  const filtered = new Set(filterPanelStyles(styles, filter.mode, filter.usage));
  const matches = style => filtered.has(style) && (!needle || normalizeName(style.name).includes(needle));
  // Relative positions can depend on anchors hidden by either search or filter.
  const filterAfterSort = Object.keys(organization.moves || {}).length > 0;
  const visible = filterAfterSort ? styles : styles.filter(matches);
  const displayed = (items, id) => {
    const ordered = sorted(items, organization, id);
    return filterAfterSort ? ordered.filter(matches) : ordered;
  };
  if (organization.view === 'list') return { list: displayed(visible, '_all'), groups: [] };
  const byId = new Map(styles.map(style => [style.id, style]));
  const buckets = new Map(organization.groups.map(group => [group.id, []]));
  const occupied = new Set(styles.filter(style => style.hidden !== true).map(style => assignedGroup(style, organization, byId)));
  for (const style of visible) (buckets.get(assignedGroup(style, organization, byId)) || buckets.get('other')).push(style);
  return { list: [], groups: organization.groups.map(group => ({ ...group, styles: displayed(buckets.get(group.id), group.id) })).filter(group => (!needle && (!occupied.has(group.id) || !filter.mode || filter.mode === 'all')) || group.styles.length) };
}

function checkedName(organization, name, id) {
  const value = name.trim();
  if (!value || value.length > 60) throw Error(t('errors.groupName'));
  if (organization.groups.some(group => group.id !== id && normalizeName(group.name) === normalizeName(value))) throw Error(t('errors.groupExists'));
  return value;
}

// A native style update may replace its outline/base or reorder the SDK catalog.
// Keep existing presentation positions; classify only genuinely new styles afresh.
export function reconcileOrganization(organization, previous, next, editedId) {
  if (!previous.length) return organization;
  const byKey = new Map(next.map(style => [styleKey(style), style]));
  const byId = new Map(next.map(style => [style.id, style]));
  const migrated = new Map(previous.map(style => {
    const key = styleKey(style), renamed = byId.get(style.id);
    return [key, byKey.has(key) ? key : renamed?.type === style.type ? styleKey(renamed) : key];
  }));
  const previousKeys = new Map([...migrated].filter(([before, after]) => before !== after).map(([before, after]) => [after, before]));
  const remap = key => migrated.get(key) || key;
  const edited = byId.get(editedId);
  const movingKey = edited ? styleKey(edited) : previousKeys.size === 1 ? previousKeys.keys().next().value : undefined;
  const remapOrganization = map => ({
    ...organization,
    ...(organization.moves ? { moves: Object.fromEntries(Object.entries(organization.moves).map(([id, list]) =>
      [id, list.map(move => move.map(key => key === null ? null : map(key)))])) } : {}),
    orders: Object.fromEntries(Object.entries(organization.orders).map(([id, keys]) => [id, keys.map(map)])),
    overrides: Object.fromEntries(Object.entries(organization.overrides).map(([key, group]) => [map(key), group])),
  });
  // The native rename may already have stored the new key before the catalog refresh.
  const before = previousKeys.size ? remapOrganization(key => previousKeys.get(key) || key) : organization;
  const result = remapOrganization(remap);
  const { orders, overrides } = result;
  const oldGroups = displayStyles(previous, { ...before, view: 'groups' }, '').groups;
  const nativeById = new Map(next.map(style => [style.id, style]));
  for (const group of oldGroups) for (const style of group.styles) {
    const key = remap(styleKey(style)), current = byKey.get(key);
    if (current && assignedGroup(current, result, nativeById) !== group.id) overrides[key] = group.id;
  }
  const retain = (before, after) => {
    const present = new Set(after);
    const known = before.map(remap).filter(key => present.has(key));
    const slots = new Set(known);
    let index = 0;
    return after.map(key => slots.has(key) ? known[index++] : key);
  };
  const withoutMoves = { ...result, moves: undefined };
  const saveIfChanged = (id, before, after, nativeOrder) => {
    const stable = retain(before, after);
    if (!stable.some((key, index) => key !== after[index])) return;
    const previousMoves = result.moves?.[id] || [];
    const movable = new Set([movingKey, ...previousMoves.map(([key]) => key)]);
    const candidate = previousMoves.length ? nativeOrder() : [...after];
    const moves = [];
    // Restore the successor first, so renaming an anchor also preserves the
    // styles that were already positioned relative to it.
    for (let i = stable.length - 1; i >= 0; i--) {
      const key = stable[i], successor = stable[i + 1];
      if (!movable.has(key) || candidate[candidate.indexOf(key) + 1] === successor) continue;
      const move = [key, successor ?? null, stable[i - 1] ?? null];
      moveBetween(candidate, ...move);
      moves.push(move);
    }
    if (stable.every((key, index) => key === candidate[index])) {
      (result.moves ??= {})[id] = moves;
      result.version = 2;
    } else {
      orders[id] = stable;
      if (result.moves) delete result.moves[id];
    }
  };
  const newGroups = displayStyles(next, { ...result, view: 'groups' }, '').groups;
  let nativeGroups;
  for (const group of oldGroups) {
    const after = newGroups.find(item => item.id === group.id).styles.map(styleKey);
    saveIfChanged(group.id, group.styles.map(styleKey), after, () => {
      nativeGroups ??= displayStyles(next, { ...withoutMoves, view: 'groups' }, '').groups;
      return nativeGroups.find(item => item.id === group.id).styles.map(styleKey);
    });
  }
  saveIfChanged('_original', sorted(previous, { ...before, sort: 'original' }, '_all').map(styleKey),
    sorted(next, { ...result, sort: 'original' }, '_all').map(styleKey),
    () => sorted(next, { ...withoutMoves, sort: 'original' }, '_all').map(styleKey));
  return JSON.stringify(result) === JSON.stringify(organization) ? organization : result;
}

export function createGroup(organization, name) {
  const value = checkedName(organization, name);
  if (organization.groups.length >= 30) throw Error(t('errors.groupLimit'));
  let next = organization.next;
  while (organization.groups.some(group => group.id === `custom-${next}`)) next += 1;
  const result = [...organization.groups];
  result.splice(result.findIndex(group => group.id === 'other'), 0, { id: `custom-${next}`, name: value });
  return { ...organization, view: 'groups', groups: result, next: next + 1 };
}

export function renameGroup(organization, id, name) {
  const value = checkedName(organization, name, id);
  return { ...organization, groups: organization.groups.map(group => group.id === id ? { ...group, name: value } : group) };
}

export function moveGroup(organization, id, target, before) {
  const moving = organization.groups.find(group => group.id === id);
  if (!moving || id === target || !organization.groups.some(group => group.id === target)) return organization;
  const result = organization.groups.filter(group => group.id !== id);
  result.splice(result.findIndex(group => group.id === target) + (before ? 0 : 1), 0, moving);
  return { ...organization, groups: result };
}

export function moveStyle(organization, styles, key, targetGroup, targetKey, before = false) {
  const style = styles.find(item => styleKey(item) === key);
  if (!style || key === targetKey || (targetGroup !== '_all' && !organization.groups.some(group => group.id === targetGroup))) return organization;
  const flat = targetGroup === '_all';
  const display = displayStyles(styles, { ...organization, view: flat ? 'list' : 'groups' }, '');
  const orders = { ...organization.orders };
  if (flat && organization.sort !== 'manual') orders._all = display.list.map(styleKey);
  const destination = (flat ? display.list : display.groups.find(group => group.id === targetGroup).styles).map(styleKey).filter(item => item !== key);
  const target = destination.indexOf(targetKey);
  destination.splice(target < 0 ? (before ? 0 : destination.length) : target + (before ? 0 : 1), 0, key);
  orders[targetGroup] = destination;
  const byId = new Map(styles.map(item => [item.id, item]));
  const overrides = !flat && assignedGroup(style, organization, byId) !== targetGroup ? { ...organization.overrides, [key]: targetGroup } : organization.overrides;
  const moves = { ...organization.moves };
  delete moves[targetGroup];
  return { ...organization, ...(organization.moves ? { moves } : {}), orders, overrides, ...(flat ? { sort: 'manual' } : {}), closed: organization.closed.filter(id => id !== targetGroup) };
}

// Preserve the visible positions inside the same native action that edits a
// style. Reads and Undo/Redo must never create a second history action.
export function organizationForStyleEdit(organization, styles) {
  const groups = displayStyles(styles, { ...organization, view: 'groups' }, '').groups;
  const { moves: _moves, ...snapshot } = organization;
  return { ...snapshot, version: 1,
    overrides: { ...organization.overrides, ...Object.fromEntries(groups.flatMap(group => group.styles.map(style => [styleKey(style), group.id]))) },
    orders: { ...organization.orders,
      ...Object.fromEntries(groups.filter(group => group.styles.length).map(group => [group.id, group.styles.map(styleKey)])),
      _original: displayStyles(styles, { ...organization, view: 'list', sort: 'original' }, '').list.map(styleKey),
    },
  };
}
