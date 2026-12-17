// What undo keeps in the saved plan has to survive a reload, and never cost someone their plan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, serialize } from '../../js/model/store.js';
import { copyPlan } from '../../js/model/edit.js';
import { useRealTime, tick, untick, confirmAll } from '../../js/model/progress.js';
import { proposeFix, applyFix, undoFix } from '../../js/model/fix.js';
import { snapshot } from '../../js/model/undo.js';
import { hm } from '../../js/model/time.js';
import { christmas, planOf, realDay } from '../helpers.js';

test('a fix\'s undo is still there after a reload', () => {
  const doc = christmas(), plan = planOf(doc, 'wrong'), was = snapshot(plan);
  plan.undo = was;
  assert.deepEqual(planOf(load(serialize(doc)), 'wrong').undo, was);
});

test('a damaged undo is dropped, and the plan still loads', () => {
  for (const undo of [null, 'x', [], {}, { ...snapshot(planOf(christmas(), 'wrong')), progress: { a: { state: 'started' } } }, { ...snapshot(planOf(christmas(), 'wrong')), servedAt: { main: {} } }]) {
    const doc = christmas();
    planOf(doc, 'wrong').undo = undo;
    assert.equal('undo' in planOf(load(serialize(doc)), 'wrong'), false, JSON.stringify(undo).slice(0, 40));
  }
});

test('a copied plan has nothing to undo, and leaving a rehearsal takes its ticks out of the undo too', () => {
  const doc = christmas(), plan = planOf(doc, 'wrong');
  applyFix(plan, proposeFix(doc, plan, { today: '', minutes: 0 }));
  plan.undoAll = { progress: {} };
  const copy = copyPlan(doc, plan);
  assert.deepEqual(['undo' in copy, 'undoAll' in copy], [false, false]);
  assert.ok(Object.keys(plan.undo.rehearsalProgress).length);
  useRealTime(plan);
  assert.deepEqual([plan.undo.rehearsalProgress, plan.undo.then.rehearsalProgress], [{}, {}]);
});

test('an undo saved before this version still loads and works; a damaged "undo all" is dropped', () => {
  const { doc, plan, at, clock } = realDay();
  at('13:20');
  plan.undo = snapshot(plan);
  delete plan.undo.doneBy;
  plan.courses[0].servedAt = '15:00';
  const again = planOf(load(serialize(doc)), 'calm');
  assert.ok(again.undo);
  undoFix(doc, plan, clock('13:20'));
  assert.equal(plan.courses[0].servedAt, '14:30');
  for (const undoAll of [null, {}, { progress: 'x' }, { progress: { a: { state: 'started' } } }]) {
    plan.undoAll = undoAll;
    assert.equal('undoAll' in planOf(load(serialize(doc)), 'calm'), false, JSON.stringify(undoAll));
  }
});

// A fix at 13:20, for parboiling nobody has started, with the day carrying on after it.
function fixed() {
  const day = realDay(), { doc, plan, at, clock, block } = day;
  untick(plan, at('13:20'), block(at('13:20'), 'Roast potatoes', 'Parboil').step.id, 'notStarted');
  at('13:20');
  const servedAt = plan.courses[0].servedAt;
  applyFix(plan, proposeFix(doc, plan, clock('13:20')));
  assert.notEqual(plan.courses[0].servedAt, servedAt);
  return { ...day, servedAt };
}
const where = (P, b) => { const p = P.place.get(b.step.id); return p ? `${p.oven.id}|${p.shelf.id}|${p.kit.id}` : ''; };

test('a tick leaves a fix\'s undo alone, and undoing the fix keeps the ticks made since', () => {
  const { doc, plan, at, clock, block, servedAt } = fixed();
  const turkey = block(at('13:26'), 'Turkey', null, 'oven');
  tick(plan, at('13:26'), turkey.step.id, { yes: true });
  tick(plan, at('13:30'), block(at('13:30'), 'Roast potatoes', 'Parboil').step.id, { yes: true });
  const jugs = plan.jobs.find((j) => j.name === 'Fill the water jugs');
  tick(plan, at('13:31'), jugs.id);
  assert.ok(plan.undo);
  const made = structuredClone(plan.progress);
  undoFix(doc, plan, clock('13:32'));
  assert.equal(plan.courses[0].servedAt, servedAt);
  assert.equal(jugs.doneBy, '14:20');
  assert.equal('undo' in plan, false);
  for (const id of [turkey.step.id, block(at('13:32'), 'Roast potatoes', 'Parboil').step.id, jugs.id]) assert.deepEqual(plan.progress[id], { ...made[id], due: plan.progress[id].due });
});

test('undoing a fix doesn\'t move what has come due since, nor take it from its oven', () => {
  const { doc, plan, at, clock } = fixed();
  const P = at('13:50'), since = P.blocks.filter((b) => b.unconfirmed && b.start >= 800);
  assert.ok(since.length, 'expected something to have come due');
  const say = (Q, b) => { const x = Q.blocks.find((y) => y.key === b.key); return `${x.state} ${x.unconfirmed} ${hm(x.start)}–${hm(x.end)} ${where(Q, x)}`; }, was = since.map((b) => say(P, b));
  undoFix(doc, plan, clock('13:50'));
  assert.deepEqual(since.map((b) => say(at('13:50'), b)), was);
});

test('a tick taken away after the fix stays away, and one confirmed stays confirmed', () => {
  const { doc, plan, at, clock } = fixed();
  confirmAll(plan, at('13:21'));
  const all = structuredClone(plan.progress), one = at('13:21').blocks.find((b) => b.state === 'done').step.id;
  untick(plan, at('13:21'), one, 'notStarted');
  undoFix(doc, plan, clock('13:21'));
  assert.equal(plan.progress[one].state, 'notStarted');
  for (const id of Object.keys(all)) if (id !== one) assert.deepEqual(plan.progress[id], all[id], id);
});
