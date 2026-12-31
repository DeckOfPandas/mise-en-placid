import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as edit from '../../js/model/edit.js';
import { compute, pin } from '../../js/model/compute.js';
import { skeleton } from '../../js/model/store.js';
import { christmas, planOf, itemOf, OFF_DAY } from '../helpers.js';

const fresh = () => { const doc = skeleton(); return { doc, plan: doc.plans[0] }; };

test('fields keep their types: numbers as numbers, blanks as null where blank means something', () => {
  const { plan } = fresh(), part = plan.items[0].parts[0], step = part.steps[0], job = plan.jobs[0];
  edit.setField(plan, 'part', part.id, 'holdMins', '30');
  edit.setField(plan, 'part', part.id, 'heightCm', '');
  edit.setField(plan, 'step', step.id, 'earliestFrom', '');
  edit.setField(plan, 'step', step.id, 'mins', '25');
  edit.setField(plan, 'job', job.id, 'doneBy', '');
  edit.setField(plan, 'plan', plan.id, 'cooks', '0');
  assert.deepEqual([part.holdMins, part.heightCm, step.earliestFrom, step.mins, job.doneBy, plan.cooks], [30, null, null, 25, null, 1],
    'expected a blank height or time to mean "none", and at least one cook');
});

test('a reminder of every 0 or blank minutes happens once', () => {
  const { plan } = fresh(), step = plan.items[0].parts[0].steps[3], r = step.reminders[0];
  edit.setField(plan, 'reminder', r.id, 'everyMins', '0', step.id);
  assert.equal(r.everyMins, null);
  edit.setField(plan, 'reminder', r.id, 'everyMins', '15', step.id);
  assert.equal(r.everyMins, 15);
});

test('turning a step into an oven step gives it what Placido needs to place it', () => {
  const { plan } = fresh(), step = plan.items[0].parts[0].steps[0];
  edit.setField(plan, 'step', step.id, 'kind', 'oven');
  assert.deepEqual({ ovenId: step.ovenId, kitId: step.kitId, tempC: step.tempC, needs: step.needs, minSize: step.minSize, wantsCrisping: step.wantsCrisping },
    { ovenId: 'auto', kitId: 'auto', tempC: 180, needs: 'tinOrTray', minSize: 'small', wantsCrisping: false });
});

test('turning an oven step into a hob step leaves its zone to Placido, with no pan', () => {
  const { doc, plan } = fresh(), step = plan.items[0].parts[0].steps[3];
  edit.setField(plan, 'step', step.id, 'kind', 'hob', null, doc.kitchens[0]);
  assert.equal(step.hobZoneId, 'auto');
  assert.equal(step.kitId, null);
});

test('adding names its target: a step goes to its part, a finishing step creates the finish', () => {
  const { plan } = fresh(), item = plan.items[0], part = item.parts[0];
  const step = edit.addStep(plan, part.id);
  assert.equal(part.steps.at(-1), step);
  const fin = edit.addStep(plan, item.id + '~fin');
  assert.deepEqual([item.finish.readyEarlyMins, item.finish.holdMins, item.finish.steps], [0, 10, [fin]]);
});

test('removing the last finishing step removes the finish, so the item goes back to its parts', () => {
  const { plan } = fresh(), item = plan.items[0];
  const fin = edit.addStep(plan, item.id + '~fin');
  edit.remove(plan, 'step', fin.id);
  assert.equal(item.finish, null);
});

test('removing the finishing steps takes every one of them at once, and leaves the parts as they were', () => {
  const { doc, plan } = fresh(), item = plan.items[0], only = item.parts[0].id;
  edit.addStep(plan, item.id + '~fin');
  edit.addStep(plan, item.id + '~fin');
  const parts = structuredClone(item.parts);
  assert.deepEqual([item.finish.steps.length, edit.unitIdsOf(item)], [2, [only, item.id + '~fin']]);
  edit.remove(plan, 'finish', 'no such food');
  assert.equal(item.finish.steps.length, 2);
  edit.remove(plan, 'finish', item.id);
  assert.equal(item.finish, null);
  assert.deepEqual([item.parts, edit.unitIdsOf(item)], [parts, [only]]);
  assert.deepEqual(compute(doc, plan, OFF_DAY).units.map((u) => u.id), [only]);
});

test('removing a course moves its food to another course', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const pudding = plan.courses.find((c) => c.name === 'Pudding');
  const its = plan.items.filter((i) => i.courseId === pudding.id);
  assert.ok(its.length, 'expected the example to have pudding');
  edit.remove(plan, 'course', pudding.id);
  assert.ok(its.every((i) => i.courseId === plan.courses[0].id));
});

test('a new item has one part with one step, and opens', () => {
  const { doc, plan } = fresh();
  const item = edit.addItem(doc, plan);
  assert.equal(item.parts.length, 1);
  assert.equal(item.parts[0].steps.length, 1);
  assert.equal(doc.ui.openItems[item.id], true);
});

test('a copied plan is separate: its own id, no ticks, real time, and edits don\'t reach the original', () => {
  const doc = christmas(), plan = planOf(doc, 'mid');
  const copy = edit.copyPlan(doc, plan);
  assert.notEqual(copy.id, plan.id);
  assert.equal(doc.currentPlanId, copy.id);
  assert.deepEqual([copy.progress, copy.rehearsalProgress, copy.rehearsalTime], [{}, {}, null]);
  copy.items[0].name = 'Changed';
  assert.notEqual(plan.items[0].name, 'Changed');
});

test('deleting a plan switches to another, and the last plan can\'t be deleted', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  doc.currentPlanId = plan.id;
  edit.deletePlan(doc, plan.id);
  assert.ok(!doc.plans.includes(plan));
  assert.equal(doc.currentPlanId, doc.plans[0].id);
  const { doc: one } = fresh();
  edit.deletePlan(one, one.plans[0].id);
  assert.equal(one.plans.length, 1);
});

test('Let Placido choose everything unpins every oven step, and the plan still places them', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const turkey = itemOf(plan, 'Turkey').parts[0].steps.find((s) => s.kind === 'oven');
  pin(plan, compute(doc, plan, OFF_DAY), turkey.id);
  const tin = doc.kit.find((k) => k.id === turkey.kitId);
  assert.ok(tin, 'expected Keep it here to pin a real piece of kit');
  edit.letPlacidoChoose(doc, plan);
  assert.deepEqual([turkey.ovenId, turkey.kitId, turkey.needs, turkey.minSize], ['auto', 'auto', tin.kind, tin.size],
    'expected the pinned tin\'s kind and size to become what the step needs');
  const P = compute(doc, plan, OFF_DAY);
  assert.ok(P.place.get(turkey.id), 'expected Placido to find the turkey a place');
});

test('a time with seconds is kept as hours and minutes', () => {
  const { plan } = fresh(), step = plan.items[0].parts[0].steps[0], job = plan.jobs[0];
  edit.setField(plan, 'course', 'main', 'servedAt', '14:30:05');
  edit.setField(plan, 'step', step.id, 'earliestFrom', '09:05:59.500');
  edit.setField(plan, 'job', job.id, 'doneBy', '12:45');
  assert.deepEqual([plan.courses[0].servedAt, step.earliestFrom, job.doneBy], ['14:30', '09:05', '12:45']);
});

test('clearing a serving time keeps the old one; clearing any other time clears it', () => {
  const doc = christmas(), plan = doc.plans[0], course = plan.courses[0], was = course.servedAt;
  for (const blank of ['', ' ']) {
    edit.setField(plan, 'course', course.id, 'servedAt', blank);
    assert.equal(course.servedAt, was);
  }
  edit.setField(plan, 'course', course.id, 'servedAt', '15:00');
  assert.equal(course.servedAt, '15:00');
  edit.setField(plan, 'job', plan.jobs[0].id, 'doneBy', '');
  assert.equal(plan.jobs[0].doneBy, null);
});
