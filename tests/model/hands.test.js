import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { hm } from '../../js/model/time.js';
import { christmas, planOf, itemOf, at, OFF_DAY } from '../helpers.js';

// The calm day is a rehearsal at 11:00 with one cook you can count on.

test('pigs in blankets\' wrapping, from 09:00, is fitted to start at 13:00, clear of the sprouts and the stuffing', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const wrap = at(plan, 'Pigs in blankets', 'Wrap in bacon')(compute(doc, plan, OFF_DAY));
  assert.equal(hm(wrap.latest), '13:00', 'expected the wrapping moved from 13:30 to 13:00');
  assert.equal(hm(wrap.from), '09:00');
});

test('the sprouts\' trimming, from 13:30, is squeezed to start at 13:30 exactly: critical, with a worth-a-look naming it', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const P = compute(doc, plan, OFF_DAY);
  const trim = at(plan, 'Sprouts', 'Trim and halve')(P);
  assert.equal(hm(trim.latest), '13:30');
  assert.equal(trim.critical, true, 'expected the trimming to have no slack');
  assert.ok(P.issues.some((i) => i.lvl === 'warn' && i.msg === 'Sprouts: trim and halve has no slack left. It has to start at 13:30 to fit around other hands-on jobs.'));
});

test('two fixed hands-on steps overlapping give one worth-a-look with one cook, and none with two', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  // Stuffing ready just in time: mixing runs 13:15–13:55, over the carrots' peeling at 13:45.
  itemOf(plan, 'Stuffing balls').parts[0].readyEarlyMins = 0;
  const crowded = (P) => P.issues.filter((i) => i.msg.startsWith('More hands-on jobs'));
  const one = crowded(compute(doc, plan, OFF_DAY));
  assert.deepEqual(one.map((i) => i.msg), ['More hands-on jobs at 13:45 than the 1 cook you can count on: Stuffing balls, Honey-roast carrots']);
  plan.cooks = 2;
  assert.equal(crowded(compute(doc, plan, OFF_DAY)).length, 0, 'expected no worth-a-look with two cooks');
});

test('a step moved earlier pulls its part\'s earlier steps back with it', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const steps = itemOf(plan, 'Pigs in blankets').parts[0].steps;
  steps.unshift({ id: 'out', kind: 'rest', label: 'Out of the fridge', mins: 10, earliestFrom: null, reminders: [] });
  const fridge = at(plan, 'Pigs in blankets', 'Out of the fridge')(compute(doc, plan, OFF_DAY));
  assert.equal(`${hm(fridge.latest)}–${hm(fridge.latest + fridge.dur)}`, '12:50–13:00', 'expected the step before the wrapping to move back 30 mins with it');
});
