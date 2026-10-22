import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

// Exercise the actual function shipped in our engine build, rather than a copy.
const sdk = await readFile(new URL('../validation/engine-built/sdk-all.js', import.meta.url), 'utf8');
const match = sdk.match(/recalculateAll:function\(\)\{([\s\S]+?)\},recalculate:function/);
assert.ok(match, 'The version-pinned SDK must expose its drawing recalculation function');
const recalculateAll = runInNewContext(`(function(){${match[1]}})`);

function drawing(name, live, calls) {
  return { Get_ParentParagraph: () => ({ IsUseInDocument: () => live.value }), GraphicObj: {
    IsUseInDocument: () => live.value,
    recalcText: () => calls.push(`${name}:invalidateText`),
    handleUpdateExtents: () => calls.push(`${name}:invalidateExtents`),
    recalculate: () => {
      if (!live.value) throw new TypeError("Cannot read properties of null (reading 'GetAbsoluteColumn')");
      calls.push(`${name}:geometry`);
    },
    recalculateText: () => calls.push(`${name}:text`),
  } };
}

test('global drawing recalculation does not visit a removed horizontal rule', () => {
  const calls = [];
  const removed = drawing('removed', { value: false }, calls);
  assert.doesNotThrow(() => recalculateAll.call({ drawingObjects: [removed] }));
  assert.deepEqual(calls, []);
});

test('a removed object cannot reach either pass between active drawings', () => {
  const calls = [];
  const first = drawing('first', { value: true }, calls);
  const removed = drawing('removed', { value: false }, calls);
  const last = drawing('last', { value: true }, calls);
  assert.doesNotThrow(() => recalculateAll.call({ drawingObjects: [first, null, removed, {}, last] }));
  assert.deepEqual(calls, [
    'first:invalidateText', 'first:invalidateExtents', 'first:geometry',
    'last:invalidateText', 'last:invalidateExtents', 'last:geometry',
    'first:text', 'last:text',
  ]);
});

test('a drawing restored by native undo is recalculated again without changing the registry', () => {
  const calls = [], membership = { value: false };
  const item = drawing('restored', membership, calls);
  const registry = [item], controller = { drawingObjects: registry };
  assert.doesNotThrow(() => recalculateAll.call(controller));
  membership.value = true;
  recalculateAll.call(controller);
  assert.equal(controller.drawingObjects, registry);
  assert.equal(registry[0], item);
  assert.deepEqual(calls, ['restored:invalidateText', 'restored:invalidateExtents', 'restored:geometry', 'restored:text']);
  calls.length = 0;
  membership.value = false;
  assert.doesNotThrow(() => recalculateAll.call(controller));
  assert.deepEqual(calls, []);
});


test('global recalculation uses paragraph membership without scanning each drawing through its run', () => {
  const calls = [];
  const item = drawing('active', { value: true }, calls);
  item.GraphicObj.IsUseInDocument = () => { throw new Error('Full drawing membership scan must not run'); };
  assert.doesNotThrow(() => recalculateAll.call({ drawingObjects: [item] }));
  assert.deepEqual(calls, ['active:invalidateText', 'active:invalidateExtents', 'active:geometry', 'active:text']);
});

test('a registered drawing with no anchoring paragraph is ignored in both passes', () => {
  const calls = [];
  const item = drawing('unanchored', { value: true }, calls);
  item.Get_ParentParagraph = () => null;
  recalculateAll.call({ drawingObjects: [item] });
  assert.deepEqual(calls, []);
});
