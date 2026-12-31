import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { hm } from '../../js/model/time.js';
import { setStop } from '../../js/model/progress.js';
import { christmas, planOf, itemOf, at, OFF_DAY, realDay } from '../helpers.js';

// The calm day is a rehearsal at 11:00 with one cook you can count on.

test('pigs in blankets\' wrapping, from 09:00, is fitted to start at 13:00, clear of the sprouts and the stuffing', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const wrap = at(plan, 'Pigs in blankets', 'Wrap in bacon')(compute(doc, plan, OFF_DAY));
  assert.equal(hm(wrap.latest), '13:00', 'expected the wrapping moved from 13:30 to 13:00');
  assert.equal(hm(wrap.from), '09:00');
});

test('the sprouts\' trimming, from 13:30, is squeezed to start at 13:30 exactly: critical, with a "Check this" naming it', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const P = compute(doc, plan, OFF_DAY);
  const trim = at(plan, 'Sprouts', 'Trim and halve')(P);
  assert.equal(hm(trim.latest), '13:30');
  assert.equal(trim.critical, true, 'expected the trimming to have no slack');
  assert.ok(P.issues.some((i) => i.lvl === 'warn' && i.msg === 'Sprouts: trim and halve has no wiggle room left. It has to start at 13:30 to fit around other hands-on jobs.'));
});

test('two fixed hands-on steps overlapping give one "Check this" with one cook, and none with two', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  // Stuffing ready just in time: mixing runs 13:15–13:55, over the carrots' peeling at 13:45.
  itemOf(plan, 'Stuffing balls').parts[0].readyEarlyMins = 0;
  const crowded = (P) => P.issues.filter((i) => i.msg.startsWith('More hands-on jobs'));
  const one = crowded(compute(doc, plan, OFF_DAY));
  assert.deepEqual(one.map((i) => i.msg), ['More hands-on jobs at 13:45 than the 1 cook can do: Stuffing balls, Honey-roast carrots']);
  plan.cooks = 2;
  assert.equal(crowded(compute(doc, plan, OFF_DAY)).length, 0, 'expected no "Check this" with two cooks');
});

test('a step moved earlier pulls its part\'s earlier steps back with it', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const steps = itemOf(plan, 'Pigs in blankets').parts[0].steps;
  steps.unshift({ id: 'out', kind: 'rest', label: 'Out of the fridge', mins: 10, earliestFrom: null, reminders: [] });
  const fridge = at(plan, 'Pigs in blankets', 'Out of the fridge')(compute(doc, plan, OFF_DAY));
  assert.equal(`${hm(fridge.latest)}–${hm(fridge.latest + fridge.dur)}`, '12:50–13:00', 'expected the step before the wrapping to move back 30 mins with it');
});

// A warning goes when its job is over. Each of these is the calm day for real, with one cook.

const NO_SLACK = 'Sprouts: trim and halve has no wiggle room left. It has to start at 13:30 to fit around other hands-on jobs.';
const said = (P, start) => P.issues.filter((i) => i.lvl === 'warn' && i.msg.startsWith(start)).map((i) => i.msg);
// Where every step is fitted to start, whatever has been ticked.
const fitted = (P) => P.blocks.map((b) => `${b.key} ${hm(b.latest)} ${b.critical ? 'critical' : ''}`);
const trimOf = (d) => d.block(d.at('09:00'), 'Sprouts', 'Trim and halve').step;

test('"No wiggle room left" goes once its step is finished, or was started at another time', () => {
  const d = realDay(), trim = trimOf(d).id, before = fitted(d.at('13:35'));
  assert.deepEqual(said(d.at('13:35'), 'Sprouts: trim and halve has'), [NO_SLACK], 'still there while it is only assumed started');
  setStop(d.plan, d.at('13:30'), trim, 'started');
  assert.deepEqual(said(d.at('13:35'), 'Sprouts: trim and halve has'), [NO_SLACK], 'started when the plan has it, it still has no room');
  setStop(d.plan, d.at('13:42'), trim, 'done');
  assert.deepEqual(said(d.at('13:42'), 'Sprouts: trim and halve has'), []);
  assert.deepEqual(fitted(d.at('13:35')), before, 'no step is fitted anywhere else for it');
  const early = realDay();
  setStop(early.plan, early.at('13:25'), trimOf(early).id, 'started');
  assert.deepEqual(said(early.at('13:26'), 'Sprouts: trim and halve has'), []);
  assert.deepEqual(fitted(early.at('13:35')), before);
  // Started later than the plan has it: said at 13:32 to be to do, and at 13:38 to be going.
  const late = realDay(), id = trimOf(late).id;
  setStop(late.plan, late.at('13:32'), id, 'notStarted');
  setStop(late.plan, late.at('13:38'), id, 'started');
  assert.equal(late.plan.progress[id].startedAt, 13 * 60 + 38);
  assert.deepEqual(said(late.at('13:39'), 'Sprouts: trim and halve has'), []);
  assert.deepEqual(fitted(late.at('13:39')), before);
  // Held as assumed, as a change to the plan leaves it, it doesn't count as finished.
  const held = realDay();
  held.plan.progress[trimOf(held).id] = { state: 'done', startedAt: 810, doneAt: 825, assumed: true, due: 810 };
  assert.deepEqual(said(held.at('13:50'), 'Sprouts: trim and halve has'), [NO_SLACK]);
  const todo = realDay();
  setStop(todo.plan, todo.at('13:40'), trimOf(todo).id, 'notStarted');
  assert.deepEqual(said(todo.at('13:40'), 'Sprouts: trim and halve has'), [NO_SLACK], 'said to be to do, it still has to be fitted in');
});

test('"More hands-on jobs than the cook can do" leaves out a job that is finished, and goes when too few are left', () => {
  const d = realDay(), part = itemOf(d.plan, 'Stuffing balls').parts[0], mix = part.steps[0].id;
  part.readyEarlyMins = 0;
  const crowd = 'More hands-on jobs at 13:45 than the 1 cook can do: Stuffing balls, Honey-roast carrots', before = fitted(d.at('13:50'));
  assert.deepEqual(said(d.at('13:50'), 'More hands-on jobs'), [crowd]);
  setStop(d.plan, d.at('13:15'), mix, 'started');
  assert.deepEqual(said(d.at('13:50'), 'More hands-on jobs'), [crowd], 'going at its own time, the two still overlap');
  setStop(d.plan, d.at('13:40'), mix, 'done');
  assert.deepEqual(said(d.at('13:50'), 'More hands-on jobs'), []);
  assert.deepEqual(fitted(d.at('13:50')), before);
  // With three at once and one of them finished, the other two are still too many for one cook.
  const three = realDay(), stuffing = itemOf(three.plan, 'Stuffing balls').parts[0];
  stuffing.readyEarlyMins = 0;
  itemOf(three.plan, 'Gravy').parts[0].steps.unshift({ id: 'boat', kind: 'handsOn', label: 'Warm the gravy boat', mins: 25, earliestFrom: null, reminders: [] });
  assert.deepEqual(said(three.at('13:50'), 'More hands-on jobs'), ['More hands-on jobs at 13:45 than the 1 cook can do: Stuffing balls, Honey-roast carrots, Gravy']);
  setStop(three.plan, three.at('13:15'), stuffing.steps[0].id, 'started');
  setStop(three.plan, three.at('13:40'), stuffing.steps[0].id, 'done');
  assert.deepEqual(said(three.at('13:50'), 'More hands-on jobs'), ['More hands-on jobs at 13:45 than the 1 cook can do: Honey-roast carrots, Gravy']);
});

test('"Not enough pairs of hands" goes with its own step, and stays when it is another job that is finished', () => {
  const d = realDay(), trim = trimOf(d), peel = d.block(d.at('09:00'), 'Honey-roast carrots', 'Peel and quarter').step.id;
  trim.earliestFrom = '13:45';
  const short = 'Not enough pairs of hands for Sprouts: trim and halve between 13:45 and 13:50', before = fitted(d.at('13:44'));
  assert.deepEqual(said(d.at('13:44'), 'Not enough'), [short]);
  setStop(d.plan, d.at('13:45'), peel, 'started');
  setStop(d.plan, d.at('13:48'), peel, 'done');
  assert.deepEqual(said(d.at('13:49'), 'Not enough'), [short], 'the carrots finished early: the message is the sprouts’ own, and nothing is fitted afresh');
  assert.deepEqual(fitted(d.at('13:49')), before);
  setStop(d.plan, d.at('13:50'), trim.id, 'started');
  assert.deepEqual(said(d.at('13:51'), 'Not enough'), [short]);
  setStop(d.plan, d.at('13:58'), trim.id, 'done');
  assert.deepEqual(said(d.at('13:58'), 'Not enough'), []);
});

test('a rehearsal’s ticks count in a rehearsal, and the day’s don’t', () => {
  const d = realDay(), trim = trimOf(d).id;
  setStop(d.plan, d.at('13:30'), trim, 'started');
  setStop(d.plan, d.at('13:42'), trim, 'done');
  const rehearsing = (time) => { d.plan.rehearsalTime = time; return compute(d.doc, d.plan, OFF_DAY); };
  assert.deepEqual(said(rehearsing(815), 'Sprouts: trim and halve has'), [NO_SLACK], 'finished on the day, but not in this rehearsal');
  setStop(d.plan, rehearsing(810), trim, 'started');
  setStop(d.plan, rehearsing(820), trim, 'done');
  assert.deepEqual(said(rehearsing(825), 'Sprouts: trim and halve has'), []);
});
