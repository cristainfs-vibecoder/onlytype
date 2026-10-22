import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDropTarget } from '../extensions/style-editor/ui/src/panel-drop-target.js';

const row = (key, top) => ({ dataset: { styleKey: key }, getBoundingClientRect: () => ({ top, bottom: top + 40, height: 40 }) });
const first = row('first', 10), second = row('second', 60);
const group = { dataset: { groupId: '_all' }, querySelector: () => null, querySelectorAll: () => [first, second] };
const event = y => ({ clientY: y, currentTarget: group, target: { closest: selector => selector === '[data-group-id]' ? group : null } });

test('the gap between flat-list rows resolves to the next row, before it', () => {
  const target = resolveDropTarget(event(55), 'style');
  assert.equal(target.style, 'second');
  assert.equal(target.group, '_all');
  assert.equal(target.before, true);
});

test('padding below flat-list rows resolves after the last row', () => {
  const target = resolveDropTarget(event(110), 'style');
  assert.equal(target.style, 'second');
  assert.equal(target.before, false);
});
