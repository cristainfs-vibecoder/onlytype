import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildOptions } from '../extensions/font-features/build-options.mjs';

test('desktop builds require isolated source and output', () => {
  assert.throws(() => buildOptions(['--desktop'], '/repo'), /require/);
  assert.throws(() => buildOptions(['--desktop', '--source', '/sdk'], '/repo'), /together/);
  assert.throws(() => buildOptions(['--source', '/sdk', '--output', '/repo/validation/engine-built'], '/repo'), /overwrite/);
  const result = buildOptions(['--desktop', '--source', '/sdk', '--output', '/out'], '/repo');
  assert.deepEqual(result, { sdk: '/sdk', output: '/out', desktop: true });
});

test('server default remains unchanged; malformed flags fail closed', () => {
  assert.equal(buildOptions([], '/repo').desktop, false);
  assert.throws(() => buildOptions(['--output'], '/repo'), /Missing/);
  assert.throws(() => buildOptions(['--approximate'], '/repo'), /Unknown/);
});
