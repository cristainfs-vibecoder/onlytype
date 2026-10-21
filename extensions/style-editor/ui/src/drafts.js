export function mergeTab(tabs, pending, selectedIndex) {
  const entry = { pos: Math.round(pending.pos * 20), val: pending.val };
  return [...tabs.filter((item, index) => index !== selectedIndex && item.pos !== entry.pos), entry].sort((first, second) => first.pos - second.pos);
}

export function removeTabDraft(tabs, selectedIndex) {
  return { tabs: tabs.filter((item, index) => index !== selectedIndex), tabIndex: -1, tabPending: false, tabDraft: { pos: 72, val: 'left' } };
}

export function visibleListLevels(selectedList, pending, prepared) {
  if (pending) return pending;
  return prepared?.id === selectedList?.id && prepared?.levels?.length ? prepared.levels : selectedList?.levels;
}
