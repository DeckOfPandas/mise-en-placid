import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toMin } from '../../js/model/time.js';
import { timeBlocks, reminderMoments } from '../../js/model/schedule.js';
import { hm } from '../../js/model/time.js';
import { christmas, planOf, itemOf } from '../helpers.js';

const span = (b) => `${hm(b.start)}–${hm(b.end)}`;
const blocksOf = (plan, itemName) => timeBlocks(plan).blocks.filter((b) => b.unit.item === itemOf(plan, itemName)).sort((a, b) => a.start - b.start);

test('a single-part item with no finish ends at serving minus its ready-early time, steps back to back', () => {
  const plan = planOf(christmas(), 'calm');
  // Roast potatoes: Main at 14:30, ready 15 mins early; 20 + 10 + 10 + 60 mins.
  const got = blocksOf(plan, 'Roast potatoes').map(span);
  assert.deepEqual(got, ['12:35–12:55', '12:55–13:05', '13:05–13:15', '13:15–14:15'],
    'expected the potatoes to work back from 14:15 (14:30 less 15 ready early)');
});

test('with a finish, the finish ends at serving less its own ready-early, and each part ends where it starts', () => {
  const plan = planOf(christmas(), 'calm');
  // The turkey’s finishing step (carve, 15) ready 5 early, so 14:10–14:25; the part (no ready-early) ends at 14:10.
  const got = blocksOf(plan, 'Turkey').map(span);
  assert.deepEqual(got, ['10:05–10:25', '10:25–13:25', '13:25–14:10', '14:10–14:25']);
  // The cabbage’s finishing step, 5 mins, ends 14:30, so parts need 14:25; chestnuts are ready 30 early.
  const chestnuts = blocksOf(plan, 'Cabbage with pancetta and chestnuts').find((b) => b.unit.title === 'Chestnuts');
  assert.equal(span(chestnuts), '13:35–13:55', 'expected the chestnuts to be out 30 mins before the finish needs them at 14:25');
});

test('two courses: each item works back from its own course', () => {
  const plan = planOf(christmas(), 'calm');
  assert.deepEqual(blocksOf(plan, 'Christmas pudding').map(span), ['14:30–16:30'], 'expected the pudding to steam up to Pudding at 16:30');
});

test('reminders repeat every so often while the step is still going, and only once without a repeat', () => {
  const block = { start: 600, end: 660, step: { reminders: [{ id: 'r1', label: 'Baste', afterMins: 20, everyMins: 20 }] } };
  assert.deepEqual(reminderMoments(block).map((m) => m.at - 600), [20, 40], 'expected +20 and +40, not +60, which is when it comes out');
  block.step.reminders[0].everyMins = null;
  assert.deepEqual(reminderMoments(block).map((m) => m.at - 600), [20], 'expected one reminder when it does not repeat');
});

test('a time with seconds means the same as without', () => {
  assert.deepEqual(['14:30', '14:30:05', '14:30:05.123', '9:30'].map(toMin), [870, 870, 870, 570]);
  assert.deepEqual(['14:30:', '14:30:5', 'half two', '', null].map(toMin), [null, null, null, null, null]);
});
