// Loading a file adds its plans. What's already here is never changed by it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addFrom, isStarter } from '../../js/model/adding.js';
import { load, serialize, skeleton, skeletonPlan } from '../../js/model/store.js';
import { compute, applyPicks } from '../../js/model/compute.js';
import { addKit } from '../../js/model/kitchens.js';
import { christmas, planOf, stepOf, OFF_DAY } from '../helpers.js';

const file = (doc) => load(serialize(doc));
const names = (list) => list.map((x) => x.name);

// Someone's own data: one plan, their kitchen and their tins.
function mine() {
  const doc = skeleton();
  doc.plans[0].name = 'Sunday lunch';
  doc.kit[0].widthCm = 41;
  return doc;
}

test('loading adds the file\'s plans, with the kitchens and kit they need, and changes nothing here', () => {
  const doc = mine(), was = structuredClone(doc), from = christmas();
  const did = addFrom(doc, file(from));
  assert.deepEqual(did.added, names(from.plans));
  assert.deepEqual(names(doc.plans), ['Sunday lunch', ...names(from.plans)]);
  assert.deepEqual(doc.plans[0], was.plans[0]);
  assert.deepEqual(doc.kitchens[0], was.kitchens[0]);
  assert.deepEqual(doc.kit.slice(0, was.kit.length), was.kit);
  assert.deepEqual(did.kitchens, names(from.kitchens));
  assert.equal(doc.currentPlanId, doc.plans.find((p) => p.name === planOf(from, from.currentPlanId).name).id, 'expected the plan the file had open');
  assert.doesNotThrow(() => load(serialize(doc)));
});

test('every added plan cooks as it did where it came from', () => {
  const doc = mine(), from = christmas();
  addFrom(doc, file(from));
  for (const plan of from.plans) {
    const there = compute(from, plan, OFF_DAY), here = compute(doc, doc.plans.find((p) => p.name === plan.name), OFF_DAY);
    const where = (P) => P.blocks.map((b) => { const p = P.place.get(b.step.id); return `${b.unit.full} ${b.start}–${b.end} ${p ? `${p.oven.name} ${p.shelf.name} ${p.kit.name}` : ''}`; });
    assert.deepEqual(where(here), where(there), plan.name);
    assert.deepEqual(here.issues.map((i) => i.msg), there.issues.map((i) => i.msg), plan.name);
  }
});

test('the same file twice adds nothing the second time, even once its plans have been looked at', () => {
  const doc = mine(), from = christmas();
  addFrom(doc, file(from));
  for (const plan of doc.plans) applyPicks(plan, compute(doc, plan, OFF_DAY).picks);
  const size = [doc.plans.length, doc.kitchens.length, doc.kit.length], again = addFrom(doc, file(from));
  assert.deepEqual(again.added, []);
  assert.deepEqual(again.already, names(from.plans));
  assert.deepEqual([doc.plans.length, doc.kitchens.length, doc.kit.length], size);
});

test('a plan that has changed since is added beside the one here, marked as loaded, and only once', () => {
  const doc = christmas(), from = christmas(), was = structuredClone(doc.plans);
  planOf(from, 'calm').courses[0].servedAt = '15:00';
  const did = addFrom(doc, file(from));
  const name = planOf(from, 'calm').name;
  assert.deepEqual(did.added, [`${name} (loaded)`]);
  assert.equal(did.already.length, from.plans.length - 1);
  assert.deepEqual(doc.plans.slice(0, was.length), was);
  const added = doc.plans.at(-1);
  assert.notEqual(added.id, 'calm');
  assert.equal(added.courses[0].servedAt, '15:00');
  assert.equal(doc.currentPlanId, added.id);
  assert.deepEqual(addFrom(doc, file(from)).added, []);
  planOf(from, 'calm').courses[0].servedAt = '15:30';
  assert.deepEqual(addFrom(doc, file(from)).added, [`${name} (loaded 2)`]);
});

test('a plan that differs only in its rehearsal, or in where Placido last put things, is the same plan', () => {
  const doc = christmas(), from = christmas();
  Object.assign(planOf(from, 'calm'), { rehearsalTime: 700, rehearsalProgress: { a: { state: 'done', startedAt: 1, doneAt: 2 } } });
  stepOf(planOf(from, 'calm'), 'Sprouts').lastPlacement = 'single|up|enamel';
  assert.deepEqual(addFrom(doc, file(from)).added, []);
  planOf(from, 'calm').progress = { a: { state: 'done', startedAt: 1, doneAt: 2 } };
  assert.equal(addFrom(doc, file(from)).added.length, 1, 'expected ticks made on the day to count');
});

test('a kitchen with the same name but other ovens is added beside the one here, and the plan uses its own', () => {
  const doc = christmas(), from = christmas(), plan = planOf(from, 'calm');
  from.plans = [plan];
  from.currentPlanId = plan.id;
  from.kitchens.find((k) => k.id === plan.kitchenId).ovens[0].widthCm = 60;
  const did = addFrom(doc, file(from));
  assert.equal(did.kitchens.length, 1);
  assert.match(did.kitchens[0], / \(loaded\)$/);
  const added = doc.plans.at(-1), kitchen = doc.kitchens.find((k) => k.id === added.kitchenId);
  assert.equal(kitchen.ovens[0].widthCm, 60);
  assert.notEqual(christmas().kitchens.find((k) => k.id === plan.kitchenId).ovens[0].widthCm, 60);
});

test('a piece of kit with the same name and kind is the same piece, and the size here stands', () => {
  const doc = christmas(), from = christmas(), plan = planOf(from, 'calm');
  from.plans = [plan];
  from.currentPlanId = plan.id;
  plan.name = 'Boxing Day';
  const large = from.kit.find((k) => k.id === 'large'), here = structuredClone(doc.kit);
  large.id = 'other-id';
  large.widthCm = 30;
  for (const i of plan.items) for (const p of i.parts) for (const s of p.steps) if (s.kitId === 'large') s.kitId = 'other-id';
  stepOf(plan, 'Turkey').kitId = 'other-id';
  const did = addFrom(doc, file(from));
  assert.deepEqual(did.kit, []);
  assert.deepEqual(doc.kit, here);
  assert.equal(stepOf(doc.plans.at(-1), 'Turkey').kitId, 'large');
});

test('kit with the same id but another name is another piece; kit no plan in the file uses stays behind', () => {
  const doc = christmas(), from = christmas(), plan = planOf(from, 'calm');
  from.plans = [plan];
  from.currentPlanId = plan.id;
  plan.name = 'Boxing Day';
  from.kit.find((k) => k.id === 'large').name = 'Grandma’s turkey tin';
  stepOf(plan, 'Turkey').kitId = 'large';
  addKit(from, 'tin');
  from.kit.at(-1).name = 'Never used';
  from.kit.at(-1).heightCm = 99;
  const did = addFrom(doc, file(from));
  assert.deepEqual(did.kit, ['Grandma’s turkey tin']);
  const id = stepOf(doc.plans.at(-1), 'Turkey').kitId;
  assert.notEqual(id, 'large');
  assert.equal(doc.kit.find((k) => k.id === id).name, 'Grandma’s turkey tin');
});

test('a starter plan nobody has touched gives way to the file, tins and all', () => {
  const doc = skeleton(), from = christmas();
  assert.equal(isStarter(doc), true);
  applyPicks(doc.plans[0], compute(doc, doc.plans[0], OFF_DAY).picks);
  doc.lastDownloaded = '2026-12-16T09:00';
  assert.equal(isStarter(load(serialize(doc))), true, 'expected drawing or downloading it not to count as touching it');
  const did = addFrom(doc, file(from));
  assert.deepEqual(did.added, names(from.plans));
  assert.deepEqual(doc.plans, file(from).plans);
  assert.deepEqual(doc.kit, file(from).kit);
  assert.deepEqual(doc.kitchens, file(from).kitchens);
});

test('any change at all keeps the starter plan', () => {
  for (const change of [(d) => { d.plans[0].items[0].parts[0].steps[0].mins = 25; }, (d) => { d.kit[0].name = 'Big tin'; }, (d) => { d.kitchens[0].ovens[0].widthCm = 50; },
    (d) => { d.plans[0].date = '2026-12-25'; }, (d) => d.plans.push(skeletonPlan(d.kitchens[0])), (d) => { d.plans[0].progress = { a: { state: 'done' } }; }]) {
    const doc = skeleton();
    change(doc);
    assert.equal(isStarter(doc), false, String(change));
    addFrom(doc, christmas());
    assert.ok(doc.plans.length > christmas().plans.length);
  }
});

test('fields this version doesn\'t know are kept, and a loaded plan has nothing to undo', () => {
  const doc = mine(), from = christmas();
  planOf(from, 'calm').fromTheFuture = { a: 1 };
  planOf(from, 'calm').undo = {};
  addFrom(doc, from);
  const added = doc.plans.find((p) => p.fromTheFuture);
  assert.deepEqual(added.fromTheFuture, { a: 1 });
  assert.equal('undo' in added, false);
});

test('when the data was last downloaded is kept, and a mangled one is dropped', () => {
  const doc = christmas();
  doc.lastDownloaded = '2026-12-16T14:05';
  assert.equal(load(serialize(doc)).lastDownloaded, '2026-12-16T14:05');
  for (const wrong of [{}, 'yesterday', 12, '2026-13-40T99:99']) assert.equal('lastDownloaded' in load({ ...christmas(), lastDownloaded: wrong }), false, String(wrong));
  assert.equal('lastDownloaded' in load(serialize(christmas())), false);
});
