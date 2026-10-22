export function resolveDropTarget(event, kind) {
  const list = event.currentTarget;
  // Gaps and padding are valid destinations too; inspect only this panel's rows.
  const nearest = elements => elements.find(element => event.clientY <= element.getBoundingClientRect().bottom) || elements.at(-1);
  const row = event.target.closest('[data-style-key]');
  let group = event.target.closest('[data-group-id]');
  if (!group) group = nearest(Array.from(list.querySelectorAll(':scope > .sp-group')));
  if (!group) return null;
  const heading = group.querySelector('.sp-group-head');
  const element = kind === 'group' ? group : row || (heading?.contains(event.target) ? heading : nearest(Array.from(group.querySelectorAll('[data-style-key]'))) || heading);
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  return { element, group: group.dataset.groupId, style: element.dataset.styleKey, before: event.clientY < rect.top + rect.height / 2 };
}
