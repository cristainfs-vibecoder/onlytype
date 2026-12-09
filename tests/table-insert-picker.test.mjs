import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { createHash } from 'node:crypto';
import * as patch from '../extensions/style-editor/menu-patch.mjs';

const original = await readFile(new URL('./fixtures/native-dimension-picker.js', import.meta.url), 'utf8');
function picker({ columns = 0, rows = 0, right = false, zoom = 1 } = {}) {
  const source = patch.patchDimensionPicker ? patch.patchDimensionPicker(original) : original;
  const events = [];
  const me = { curColumns: columns, curRows: rows, direction: right ? 'right' : 'left', itemSize: 20,
    areaMouseCatcher: { width: () => 200 },
    setTableSize(columns, rows) { this.curColumns = Math.min(columns, 10); this.curRows = Math.min(rows, 8); },
    trigger(name, owner, columns, rows) { events.push([columns, rows]); } };
  const handlers = source.slice(source.indexOf('                var onMouseMove ='), source.indexOf('                if (rootEl){'));
  const click = runInNewContext(`(function(){${handlers};return onHighLightedMouseClick;})()`, { me, options: {}, Common: { Utils: { zoom: () => zoom } } });
  return { click, events };
}

test('table picker computes 2x2 from the click even without a preceding mousemove', () => {
  const p = picker();
  p.click({ offsetX: 30, offsetY: 30 });
  assert.deepEqual(p.events, [[2, 2]]);
});
test('table picker uses click coordinates instead of stale hover dimensions', () => {
  const p = picker({ columns: 5, rows: 4 });
  p.click({ offsetX: 30, offsetY: 30 });
  assert.deepEqual(p.events, [[2, 2]]);
});
test('table picker retains native RTL and zoom coordinate handling', () => {
  for (const [options, event] of [[{ right: true }, { offsetX: 170, offsetY: 30 }], [{ zoom: 2 }, { offsetX: 15, offsetY: 15 }]]) {
    const p = picker(options); p.click(event);
    assert.deepEqual(p.events, [[2, 2]]);
  }
});
test('table picker does not emit empty dimensions at its top or left edge', () => {
  for (const event of [{ offsetX: 0, offsetY: 30 }, { offsetX: 30, offsetY: 0 }]) {
    const p = picker(); p.click(event); assert.deepEqual(p.events, []);
  }
});
test('dimension picker patch accepts only its pinned native source and rejects changed anchors', () => {
  assert.equal(createHash('sha256').update(original).digest('hex'), patch.hashes.picker);
  assert.throws(() => patch.patchDimensionPicker('different source'), /Incompatible/);
});
