// What undo keeps in the saved plan has to survive a reload, and never cost someone their plan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, serialize } from '../../js/model/store.js';
import { copyPlan } from '../../js/model/edit.js';
import { useRealTime } from '../../js/model/progress.js';
import { snapshot } from '../../js/model/undo.js';
import { christmas, planOf } from '../helpers.js';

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
  plan.undo = snapshot(plan);
  assert.equal('undo' in copyPlan(doc, plan), false);
  assert.ok(Object.keys(plan.undo.rehearsalProgress).length);
  useRealTime(plan);
  assert.deepEqual(plan.undo.rehearsalProgress, {});
});
