import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute, pin } from '../../js/model/compute.js';
import { tick, untick, useRealTime } from '../../js/model/progress.js';
import { nudgeReady } from '../../js/model/fix.js';
import { christmas, planOf, OFF_DAY } from '../helpers.js';

// The calm day, rehearsed at 11:00: the potatoes' peeling (window from 11:00) hasn't started.
function rehearsal() {
  const doc = christmas(), plan = planOf(doc, 'calm');
  plan.rehearsalTime = 660;
  const peel = compute(doc, plan, OFF_DAY).blocks.find((b) => b.unit.title === 'Roast potatoes' && b.state === 'notStarted');
  return { doc, plan, id: peel.step.id };
}
const stateOf = (doc, plan, id) => compute(doc, plan, OFF_DAY).blocks.find((b) => b.step.id === id);

test('a tap starts a step now, a second marks it done, and a third asks before undoing', () => {
  const { doc, plan, id } = rehearsal();
  assert.equal(tick(plan, compute(doc, plan, OFF_DAY), id), 'ticked');
  assert.deepEqual(plan.rehearsalProgress[id], { state: 'started', startedAt: 660, doneAt: null });
  assert.equal(stateOf(doc, plan, id).start, 660, 'expected a real start to move the step to when it began');
  plan.rehearsalTime = 680;
  tick(plan, compute(doc, plan, OFF_DAY), id);
  assert.deepEqual(plan.rehearsalProgress[id], { state: 'done', startedAt: 660, doneAt: 680 });
  assert.equal(tick(plan, compute(doc, plan, OFF_DAY), id), 'ask', 'expected a done circle to ask, not cycle');
  assert.deepEqual(plan.progress || {}, {}, 'expected rehearsal ticks to leave the real ones alone');
});

test('"Not started" in a rehearsal is kept explicitly, and going back to real time clears it', () => {
  const { doc, plan, id } = rehearsal();
  untick(plan, compute(doc, plan, OFF_DAY), id, 'notStarted');
  // Without it, a rehearsal assumes an unticked step went to plan.
  assert.deepEqual(plan.rehearsalProgress[id], { state: 'notStarted', saidAt: 660 });
  useRealTime(plan);
  assert.deepEqual(plan.rehearsalProgress, {});
});

test('"Still going" keeps the real start', () => {
  const { doc, plan, id } = rehearsal();
  plan.rehearsalProgress = { [id]: { state: 'done', startedAt: 650, doneAt: 670 } };
  untick(plan, compute(doc, plan, OFF_DAY), id, 'started');
  assert.deepEqual(plan.rehearsalProgress[id], { state: 'started', startedAt: 650, doneAt: null });
});

test('on another day, on real time, nothing can be ticked', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  useRealTime(plan);
  const P = compute(doc, plan, OFF_DAY), id = P.blocks[0].step.id;
  assert.equal(P.now, null);
  assert.equal(tick(plan, P, id), 'none');
  assert.deepEqual(plan.progress || {}, {});
});

test('nudging ready time never goes below just in time', () => {
  const doc = christmas(), plan = planOf(doc, 'calm'), part = plan.items[0].parts[0];
  part.readyEarlyMins = 10;
  nudgeReady(plan, part.id, 5);
  assert.equal(part.readyEarlyMins, 15);
  nudgeReady(plan, part.id, -30);
  assert.equal(part.readyEarlyMins, 0);
});

test('Keep it here pins the oven and kit Placido chose, and the plan stays where it was', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const P = compute(doc, plan, OFF_DAY);
  const b = P.blocks.find((x) => x.step.kind === 'oven' && x.step.ovenId === 'auto' && x.step.kitId === 'auto');
  const before = P.place.get(b.step.id);
  pin(plan, P, b.step.id);
  assert.equal(b.step.ovenId, before.oven.id);
  assert.equal(b.step.kitId, before.kit.id);
  const after = compute(doc, plan, OFF_DAY).place.get(b.step.id);
  assert.deepEqual([after.oven.id, after.shelf.id, after.kit.id], [before.oven.id, before.shelf.id, before.kit.id]);
});
