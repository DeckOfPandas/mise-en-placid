import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute } from '../../js/model/compute.js';
import { rehearse, useRealTime } from '../../js/model/progress.js';
import { hm } from '../../js/model/time.js';
import { christmas, planOf, stepOf, at, OFF_DAY } from '../helpers.js';

test('mid-rehearsal at 13:20: the turkey started at 10:30 comes out at 13:30, the table is late, and earlier steps count as done', () => {
  const doc = christmas(), plan = planOf(doc, 'mid');
  const P = compute(doc, plan, OFF_DAY);
  const roast = at(plan, 'Turkey')(P);
  assert.equal(`${roast.state} ${hm(roast.start)}–${hm(roast.end)}`, 'started 10:30–13:30');
  const table = P.jobs.find((j) => j.job.name === 'Lay the table');
  assert.equal(table.late, true, 'expected Lay the table to be late');
  assert.equal(hm(table.latest), '13:10', 'expected Lay the table to say it should have started at 13:10');
  const butter = at(plan, 'Turkey', 'Butter, season and stuff the neck')(P);
  assert.equal(`${butter.state} ${butter.implicit}`, 'done true', 'expected an unticked step that ended before 13:20 to count as done');
});

test('it\'s all gone wrong at 13:40: the turkey started at 10:50 makes the Turkey ready at 14:50, after its 14:30 serving', () => {
  const doc = christmas(), plan = planOf(doc, 'wrong');
  const P = compute(doc, plan, OFF_DAY);
  assert.deepEqual(P.late.map((x) => `${x.item.name} ${hm(x.ready)} > ${hm(x.serve)}`), ['Turkey 14:50 > 14:30']);
  assert.ok(P.issues.some((i) => i.lvl === 'bad' && i.msg === 'Turkey won’t be ready until 14:50. It’s needed at 14:30.'));
});

test('a started oven step keeps its oven, shelf and kit when placing runs again', () => {
  const doc = christmas(), plan = planOf(doc, 'mid');
  const carrots = stepOf(plan, 'Honey-roast carrots');
  carrots.lastPlacement = 'single|low|small';
  plan.rehearsalProgress[carrots.id] = { state: 'started', startedAt: 13 * 60 + 15, doneAt: null };
  const p = compute(doc, plan, OFF_DAY).place.get(carrots.id);
  assert.equal(`${p.oven.id}|${p.shelf.id}|${p.kit.id}`, 'single|low|small');
});

test('on real time, a plan dated another day has no now: nothing is late and nothing is assumed finished', () => {
  const doc = christmas(), plan = planOf(doc, 'xmas-away');
  const P = compute(doc, plan, OFF_DAY);
  assert.equal(P.now, null);
  assert.equal(P.blocks.filter((b) => b.state !== 'notStarted' || b.late).length, 0);
  assert.equal(P.jobs.filter((j) => j.late).length, 0);
  assert.equal(compute(doc, plan, { today: '2026-12-27', minutes: 600 }).now, 600, 'expected real time on the plan\'s own day');
});

test('going back to real time clears rehearsal ticks, not real ones', () => {
  const plan = planOf(christmas(), 'mid');
  plan.progress = { t1: { state: 'done', startedAt: 600, doneAt: 620 } };
  useRealTime(plan);
  assert.equal(plan.rehearsalTime, null);
  assert.deepEqual(plan.rehearsalProgress, {});
  assert.deepEqual(plan.progress, { t1: { state: 'done', startedAt: 600, doneAt: 620 } });
});

test('a rehearsal starts at the first step, and never at no time at all', () => {
  const doc = christmas(), plan = planOf(doc, 'xmas-away'), clock = { today: '2026-12-14', minutes: 19 * 60 + 3 };
  const start = () => { plan.rehearsalTime = null; rehearse(plan, compute(doc, plan, clock), clock); return hm(plan.rehearsalTime); };
  const first = Math.min(...compute(doc, plan, clock).blocks.map((b) => b.start));
  assert.equal(start(), hm(Math.floor(first / 5) * 5));
  plan.items = [];
  plan.jobs = [{ id: 'j1', name: 'Open the red', doneBy: null, mins: 5 }, { id: 'j2', name: 'Lay the table', doneBy: '12:45', mins: 15 }];
  assert.equal(start(), '12:30', 'expected the first job with a time');
  plan.jobs = [];
  plan.courses = [{ id: 'main', name: 'Main', servedAt: '14:30' }];
  assert.equal(start(), '14:30', 'expected the serving time');
  plan.courses[0].servedAt = '';
  assert.equal(start(), '19:00', 'expected the time it is');
});
