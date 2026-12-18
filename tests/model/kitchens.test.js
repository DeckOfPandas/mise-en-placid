import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../../js/model/kitchens.js';
import { compute, pin } from '../../js/model/compute.js';
import { christmas, planOf, itemOf, OFF_DAY } from '../helpers.js';

const turkeyRoast = (plan) => itemOf(plan, 'Turkey').parts[0].steps.find((s) => s.kind === 'oven');

test('fields keep their types: sizes as numbers, crisping as yes or no', () => {
  const doc = christmas(), kitchen = doc.kitchens[0], oven = kitchen.ovens[0], shelf = oven.setups[0].shelves[0];
  k.setField(doc, kitchen.id, 'oven', oven.id, 'widthCm', '52');
  k.setField(doc, kitchen.id, 'shelf', shelf.id, 'headroomCm', '', oven.id);
  k.setField(doc, kitchen.id, 'shelf', shelf.id, 'crisps', false, oven.id);
  k.setField(doc, kitchen.id, 'kit', doc.kit[0].id, 'heightCm', '7');
  assert.deepEqual([oven.widthCm, shelf.headroomCm, shelf.crisps, doc.kit[0].heightCm], [52, 0, false, 7]);
});

test('removing a piece of kit unpins every step that used it, in every plan', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const roast = turkeyRoast(plan);
  pin(plan, compute(doc, plan, OFF_DAY), roast.id);
  const tin = doc.kit.find((x) => x.id === roast.kitId);
  k.remove(doc, null, 'kit', tin.id);
  assert.ok(!doc.kit.includes(tin));
  assert.deepEqual([roast.kitId, roast.needs, roast.minSize], ['auto', tin.kind, tin.size],
    'expected the step to ask Placido for the same kind and size');
  const pan = plan.items.flatMap((i) => i.parts.flatMap((p) => p.steps)).find((s) => s.kind === 'hob' && s.kitId);
  k.remove(doc, null, 'kit', pan.kitId);
  assert.equal(pan.kitId, null);
});

test('removing an oven leaves its pinned steps flagged, so you choose again', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const roast = turkeyRoast(plan);
  pin(plan, compute(doc, plan, OFF_DAY), roast.id);
  k.remove(doc, plan.kitchenId, 'oven', roast.ovenId);
  const P = compute(doc, plan, OFF_DAY);
  assert.ok(P.issues.some((i) => i.lvl === 'bad' && i.ids.some((id) => id.endsWith('/' + roast.id))),
    'expected a clash on the turkey, pinned to an oven that has gone');
});

test('deleting a kitchen moves its plans to another, and the last kitchen stays', () => {
  const doc = christmas(), home = doc.kitchens[0];
  const its = doc.plans.filter((p) => p.kitchenId === home.id);
  assert.ok(its.length && doc.kitchens.length > 1, 'expected the example to cook in two kitchens');
  k.remove(doc, home.id, 'kitchen', home.id);
  assert.ok(its.every((p) => p.kitchenId === doc.kitchens[0].id));
  assert.equal(doc.ui.kitchenShown, doc.kitchens[0].id);
  k.remove(doc, doc.kitchens[0].id, 'kitchen', doc.kitchens[0].id);
  assert.equal(doc.kitchens.length, 1);
});

test('a copied kitchen keeps its oven ids, so a plan moved to it keeps its pins', () => {
  const doc = christmas(), plan = planOf(doc, 'calm');
  const roast = turkeyRoast(plan);
  pin(plan, compute(doc, plan, OFF_DAY), roast.id);
  const copy = k.copyKitchen(doc, plan.kitchenId);
  assert.equal(doc.ui.kitchenShown, copy.id);
  plan.kitchenId = copy.id;
  assert.ok(compute(doc, plan, OFF_DAY).place.get(roast.id), 'expected the pinned turkey to still find its place');
});

test('a new kitchen has an oven with two shelves and four hob zones', () => {
  const doc = christmas();
  const kitchen = k.newKitchen(doc);
  assert.deepEqual([kitchen.ovens.length, kitchen.ovens[0].setups[0].shelves.length, kitchen.hobZones.length], [1, 2, 4]);
  assert.equal(doc.ui.kitchenShown, kitchen.id);
});
