import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const patch = await readFile(new URL('../extensions/vertical-scroll/sdkjs.patch', import.meta.url), 'utf8');
const schedule = patch.match(/^\+\tthis\.ScheduleVerticalScrollPaint = function[\s\S]*?^\+\t};/m)[0]
  .split('\n').map(line => line.slice(1)).join('\n');

test('the native Mac scroll frame paints once without drawing an unseen page', () => {
  const frames = [];
  const window = {
    webkit: { messageHandlers: { desktopReady: {} } },
    requestAnimationFrame(fn) { frames.push(fn); return frames.length; },
  };
  let paints = 0;
  const controller = {
    m_bIsScroll: true, m_dScrollY: 10, verticalScrollFrame: null,
    m_oApi: { bInit_word_control: true, isLongAction: () => false },
    CanAdvanceVerticalScrollPaint: () => true,
    PaintPendingScroll() { paints++; },
    PrepareAdjacentScrollPage() { assert.fail('A scroll frame must not draw an unseen page'); },
  };
  runInNewContext('(function () {' + schedule + '})', { window, performance: { now: () => 0 } }).call(controller);
  controller.ScheduleVerticalScrollPaint(0);
  controller.ScheduleVerticalScrollPaint(5);
  assert.equal(frames.length, 1);
  frames[0]();
  assert.equal(paints, 1);
  assert.equal(controller.verticalScrollPainted, true);
});
