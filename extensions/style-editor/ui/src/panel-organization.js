const groups = [['headings', 'Títulos'], ['body', 'Textos'], ['quotes', 'Citações'], ['notes', 'Notas e elementos'], ['toc', 'Sumários'], ['characters', 'Caractere'], ['other', 'Outros']];
const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
export const normalizeName = value => String(value).normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR').trim();
// Runtime SDK ids change on reopening. Names and types also survive copies and documents created from a DOTX.
export const styleKey = style => JSON.stringify([style.type, style.name]);
export const defaultOrganization = () => ({ version: 1, view: 'groups', sort: 'az', groupSort: 'structure', groups: groups.map(([id, name]) => ({ id, name })), closed: ['body', 'quotes', 'notes', 'toc', 'characters', 'other'], overrides: {}, orders: {}, next: 1 });

export function parseOrganization(json) {
  const fallback = defaultOrganization();
  if (!json || json.length > 262144) throw Error('Organização de estilos inválida ou incompatível.');
  const data = JSON.parse(json);
  if (data.version !== 1 || !Array.isArray(data.groups) || data.groups.length > 30) throw Error('Organização de estilos inválida ou incompatível.');
  const valid = data.groups.every(g => g && typeof g.id === 'string' && /^(headings|body|quotes|notes|toc|characters|other|custom-\d+)$/.test(g.id) && typeof g.name === 'string' && g.name.trim().length > 0 && g.name.length <= 60);
  const ids = new Set(data.groups.map(g => g.id));
  if (!valid || ids.size !== data.groups.length || groups.some(([id]) => !ids.has(id))) throw Error('Organização de estilos inválida ou incompatível.');
  return { ...fallback, groups: data.groups.map(({ id, name }) => ({ id, name })),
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
  return styles.map((style, index) => ({ style, index })).sort((a, b) => {
    if (mode === 'original') return (saved.get(styleKey(a.style)) ?? 10000 + a.index) - (saved.get(styleKey(b.style)) ?? 10000 + b.index);
    if (mode === 'manual') return (saved.get(styleKey(a.style)) ?? 10000 + a.index) - (saved.get(styleKey(b.style)) ?? 10000 + b.index);
    const difference = mode === 'structure' ? level(a.style) - level(b.style) : 0;
    return difference || collator.compare(a.style.name, b.style.name) * (mode === 'za' ? -1 : 1) || a.index - b.index;
  }).map(item => item.style);
}

export function displayStyles(styles, organization, query) {
  const needle = normalizeName(query);
  const visible = styles.filter(style => normalizeName(style.name).includes(needle));
  if (organization.view === 'list') return { list: sorted(visible, organization, '_all'), groups: [] };
  const byId = new Map(styles.map(style => [style.id, style]));
  const buckets = new Map(organization.groups.map(group => [group.id, []]));
  for (const style of visible) (buckets.get(assignedGroup(style, organization, byId)) || buckets.get('other')).push(style);
  return { list: [], groups: organization.groups.filter(group => !needle || buckets.get(group.id).length).map(group => ({ ...group, styles: sorted(buckets.get(group.id), organization, group.id) })) };
}

function checkedName(organization, name, id) {
  const value = name.trim();
  if (!value || value.length > 60) throw Error('Informe um nome de até 60 caracteres.');
  if (organization.groups.some(group => group.id !== id && normalizeName(group.name) === normalizeName(value))) throw Error('Já existe um grupo com esse nome.');
  return value;
}

// A native style update may replace its outline/base or reorder the SDK catalog.
// Keep existing presentation positions; classify only genuinely new styles afresh.
export function reconcileOrganization(organization, previous, next) {
  if (!previous.length) return organization;
  const byKey = new Map(next.map(style => [styleKey(style), style]));
  const byId = new Map(next.map(style => [style.id, style]));
  const migrated = new Map(previous.map(style => {
    const key = styleKey(style), renamed = byId.get(style.id);
    return [key, byKey.has(key) ? key : renamed?.type === style.type ? styleKey(renamed) : key];
  }));
  const previousKeys = new Map([...migrated].filter(([before, after]) => before !== after).map(([before, after]) => [after, before]));
  const remap = key => migrated.get(key) || key;
  const remapOrganization = map => ({
    ...organization,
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
  const saveIfChanged = (id, before, after) => {
    const stable = retain(before, after);
    if (stable.some((key, index) => key !== after[index])) orders[id] = stable;
  };
  const newGroups = displayStyles(next, { ...result, view: 'groups' }, '').groups;
  for (const group of oldGroups) saveIfChanged(group.id, group.styles.map(styleKey), newGroups.find(item => item.id === group.id).styles.map(styleKey));
  saveIfChanged('_original', sorted(previous, { ...before, sort: 'original' }, '_all').map(styleKey), sorted(next, { ...result, sort: 'original' }, '_all').map(styleKey));
  return JSON.stringify(result) === JSON.stringify(organization) ? organization : result;
}

export function createGroup(organization, name) {
  const value = checkedName(organization, name);
  if (organization.groups.length >= 30) throw Error('Limite de 30 grupos.');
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
  return { ...organization, orders, overrides, ...(flat ? { sort: 'manual' } : {}), closed: organization.closed.filter(id => id !== targetGroup) };
}

// Preserve the visible positions inside the same native action that edits a
// style. Reads and Undo/Redo must never create a second history action.
export function organizationForStyleEdit(organization, styles) {
  const groups = displayStyles(styles, { ...organization, view: 'groups' }, '').groups;
  return { ...organization,
    overrides: { ...organization.overrides, ...Object.fromEntries(groups.flatMap(group => group.styles.map(style => [styleKey(style), group.id]))) },
    orders: { ...organization.orders,
      ...Object.fromEntries(groups.filter(group => group.styles.length).map(group => [group.id, group.styles.map(styleKey)])),
      _original: displayStyles(styles, { ...organization, view: 'list', sort: 'original' }, '').list.map(styleKey),
    },
  };
}
