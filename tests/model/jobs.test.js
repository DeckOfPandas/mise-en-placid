// Table jobs go with their course: the one they say, or else the first served at or after they're done by.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courseOfJob, moveCourses } from '../../js/model/schedule.js';
import { proposeFix, applyFix, undoFix } from '../../js/model/fix.js';
import { byHand } from '../../js/model/moving.js';
import { setField, remove } from '../../js/model/edit.js';
import { untick, tick } from '../../js/model/progress.js';
import { load, serialize } from '../../js/model/store.js';
import { hm } from '../../js/model/time.js';
import { christmas, planOf, realDay } from '../helpers.js';

const doneBy = (plan) => Object.fromEntries(plan.jobs.map((j) => [j.name, j.doneBy]));
const jobOf = (plan, name) => plan.jobs.find((j) => j.name === name);
const CANDLES = 'Light the candles', TABLE = 'Lay the table', JUGS = 'Fill the water jugs';
const add = (plan, more) => { const j = { id: 'j-' + plan.jobs.length, name: 'Extra', doneBy: null, mins: 5, note: '', ...more }; plan.jobs.push(j); return j; };

test('a job\'s course is the one it says, or the first served at or after its time', () => {
  const plan = planOf(christmas(), 'calm'), [main, pudding] = plan.courses;
  assert.equal(`${main.servedAt} ${pudding.servedAt}`, '14:30 16:30');
  assert.equal(courseOfJob(plan, { doneBy: '13:00' }), main);
  assert.equal(courseOfJob(plan, { doneBy: '14:30' }), main);
  assert.equal(courseOfJob(plan, { doneBy: '14:31' }), pudding);
  assert.equal(courseOfJob(plan, { doneBy: '17:00' }), null, 'after the last course: none');
  assert.equal(courseOfJob(plan, { doneBy: '13:00', courseId: pudding.id }), pudding);
  assert.equal(courseOfJob(plan, { doneBy: '13:00', courseId: 'gone' }), main);
  assert.equal(courseOfJob(plan, { doneBy: null, courseId: main.id }), null);
  plan.courses.reverse();
  assert.equal(courseOfJob(plan, { doneBy: '13:00' }), main, 'in order of serving, not of listing');
});

test('moved by hand, a course takes its own jobs with it and no others', () => {
  const plan = planOf(christmas(), 'calm');
  add(plan, { name: 'Warm the bowls', doneBy: '16:20' });
  add(plan, { name: 'Wash up', doneBy: '18:00' });
  add(plan, { name: 'Chill the dessert wine', doneBy: '12:00', courseId: plan.courses[1].id });
  const was = doneBy(plan);
  setField(plan, 'course', plan.courses[0].id, 'servedAt', '15:00');
  const now = doneBy(plan);
  for (const name of [CANDLES, TABLE, JUGS]) assert.equal(now[name], hm(+was[name].slice(0, 2) * 60 + +was[name].slice(3) + 30), name);
  for (const name of ['Warm the bowls', 'Wash up', 'Chill the dessert wine']) assert.equal(now[name], was[name], name);
  assert.ok(Object.keys(was).some((n) => was[n] == null && now[n] == null), 'expected an any-time job left alone');
  setField(plan, 'course', plan.courses[1].id, 'servedAt', '16:45');
  assert.equal(doneBy(plan)['Warm the bowls'], '16:35');
  assert.equal(doneBy(plan)['Chill the dessert wine'], '12:15');
  assert.equal(plan.jobs.some((j) => j.courseId && j.name !== 'Chill the dessert wine'), false, 'what\'s worked out isn\'t stored');
});

test('on the day, a ticked or unconfirmed job stays, by either route; undoing the fix puts the others back', () => {
  for (const route of ['fix', 'hand']) {
    const { doc, plan, at, clock, block } = realDay();
    untick(plan, at('13:20'), block(at('13:20'), 'Roast potatoes', 'Parboil').step.id, 'notStarted');
    tick(plan, at('13:20'), jobOf(plan, JUGS).id); // ticked ahead of its time
    const P = at('13:20'), held = P.jobs.filter((j) => !j.any && j.state !== 'notStarted'), was = doneBy(plan);
    assert.ok(held.some((j) => j.unconfirmed) && held.some((j) => !j.unconfirmed));
    if (route === 'fix') {
      const fix = proposeFix(doc, plan, clock('13:20'));
      assert.notEqual(fix.plan.jobs.find((j) => j.name === CANDLES).doneBy, was[CANDLES], 'expected the proposal to have them moved');
      assert.match(fix.text, /Serve the main at 14:40, not 14:30\. Pudding moves to 16:40\. 1 table job moves too\./);
      applyFix(plan, fix);
    } else byHand(doc, plan, clock('13:20'), () => setField(plan, 'course', plan.courses[0].id, 'servedAt', '14:40'));
    const now = doneBy(plan);
    assert.notEqual(now[CANDLES], was[CANDLES]);
    for (const j of held) {
      assert.equal(now[j.job.name], was[j.job.name], j.job.name);
      const after = at('13:20').jobs.find((x) => x.job.id === j.job.id);
      assert.equal(`${after.state} ${after.start}–${after.end}`, `${j.state} ${j.start}–${j.end}`);
    }
    if (route === 'fix') { undoFix(doc, plan, clock('13:20')); assert.deepEqual(doneBy(plan), was); }
  }
});

test('a fix in a rehearsal moves them all, so the day itself is right afterwards', () => {
  const doc = christmas(), plan = planOf(doc, 'wrong'), was = doneBy(plan), off = { today: '2026-12-14', minutes: 1140 };
  const fix = proposeFix(doc, plan, off);
  applyFix(plan, fix);
  for (const j of plan.jobs) assert.equal(j.doneBy, was[j.name] && hm(+was[j.name].slice(0, 2) * 60 + +was[j.name].slice(3) + 20), j.name);
});

test('removing a course leaves its jobs to be worked out again, and a stored course survives a reload', () => {
  const doc = christmas(), plan = planOf(doc, 'calm'), j = add(plan, { doneBy: '13:00', courseId: plan.courses[1].id });
  assert.equal(planOf(load(serialize(doc)), 'calm').jobs.at(-1).courseId, j.courseId);
  remove(plan, 'course', plan.courses[1].id);
  assert.equal('courseId' in j, false);
  assert.equal(courseOfJob(plan, j), plan.courses[0]);
});

test('old files load unchanged', () => {
  const doc = christmas();
  assert.deepEqual(load(serialize(doc)), doc);
  assert.equal(doc.plans.some((p) => p.jobs.some((j) => 'courseId' in j)), false);
});

test('a job never goes back past midnight', () => {
  const plan = planOf(christmas(), 'calm');
  moveCourses(plan, { [plan.courses[0].id]: '00:30' });
  assert.ok(plan.jobs.filter((j) => j.doneBy).every((j) => j.doneBy <= '00:30'));
});
