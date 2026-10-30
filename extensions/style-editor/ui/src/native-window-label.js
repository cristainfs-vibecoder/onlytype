// The 10.0.0-169 PluginWindow API accepts a description but does not expose
// accessible names for its modal or iframe. Label only this plugin's host.
export function labelNativePluginWindow(frame, title) {
  const targets = [[frame, 'title'], [frame?.closest('.plugin-dialog[role="dialog"]'), 'aria-label']].filter(([element]) => element);
  const previous = targets.map(([element, attribute]) => element.getAttribute(attribute));
  for (const [element, attribute] of targets) element.setAttribute(attribute, title);
  return () => targets.forEach(([element, attribute], index) => {
    if (element.getAttribute(attribute) !== title) return;
    if (previous[index] === null) element.removeAttribute(attribute);
    else element.setAttribute(attribute, previous[index]);
  });
}
