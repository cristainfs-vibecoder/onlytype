import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { lastLineProfile, encodeLastLineProfile, lastLineError } from '../extensions/style-editor/ui/src/last-line-profile.js';

const context = { AscWord: {} };
context.window = context;
vm.runInNewContext(await readFile(new URL('../extensions/paragraph-composer/last-line.js', import.meta.url), 'utf8'), context);
const engine = context.AscWord.LastLineAdjustment;
const choose = (profile, words, lines, count) => engine.choose(encodeLastLineProfile(profile), lines, words, count);
const on = { enabled: true, words: 3, min: 1, max: 3 };

test('stores disabled settings and initializes absent settings to the Figma defaults', () => {
  assert.deepEqual(lastLineProfile(undefined), { ...on, enabled: false });
  const off = { enabled: false, words: 2, min: 2, max: 5 };
  assert.deepEqual(lastLineProfile(encodeLastLineProfile(off)), off);
});

test('starts at the minimum and applies the first attempt that removes exactly one line', () => {
  const trials = [];
  assert.equal(choose({ ...on, min: 2, max: 4 }, 3, 4, n => {
    trials.push(n);
    return n === 3 ? 3 : 4;
  }), 3);
  assert.deepEqual(trials, [2, 3]);
});

test('honors both cutoffs and skips invalid ranges', () => {
  const trials = [];
  assert.equal(choose({ ...on, max: 2 }, 1, 4, n => { trials.push(n); return 4; }), 0);
  assert.deepEqual(trials, [1, 2]);
  for (const [profile, words, lines] of [[on, 4, 4], [on, 0, 4], [on, 1, 1], [{ ...on, enabled: false }, 1, 4], [{ ...on, min: 4 }, 1, 4]]) {
    assert.equal(choose(profile, words, lines, () => assert.fail('unexpected trial')), 0);
  }
  assert.match(lastLineError({ ...on, min: 4 }), /mínima/);
  assert.equal(lastLineError({ ...on, min: 3 }), '');
});
