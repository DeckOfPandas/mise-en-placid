import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../../js/model/kitchens.js';
import { applyPicks, compute, pin } from '../../js/model/compute.js';
import { insideOf, placesOfOven } from '../../js/model/ovens.js';
import { christmas, planOf, itemOf, homeOvens, roasts, OFF_DAY } from '../helpers.js';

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

// Shelves and setups, in the three-oven kitchen.
const home = () => { const { doc, plan } = roasts([['Ham', '11:00', '12:00', { cm: 9 }]], homeOvens()); return { doc, plan, kitchen: doc.kitchens[0], bot: doc.kitchens[0].ovens[1] }; };
const shelves = (setup) => setup.shelves.map((s) => `${s.name} ${s.headroomCm}`);
const place = (oven, name) => placesOfOven(oven).find((p) => p.name === name).key;
const depths = (oven) => insideOf(oven).setups.map((x) => x.shelves.map((s) => `${s.name} ${s.depthCm}`).join(', '));

test('a new shelf goes first, with half the headroom of the shelf that was first, and the shelves below stay where they were', () => {
  const { doc, kitchen, bot } = home(), two = bot.setups[0], was = depths(bot)[0];
  const added = k.addShelf(doc, kitchen.id, bot.id, two.id);
  assert.equal(two.shelves[0], added);
  assert.deepEqual(shelves(two), ['Shelf 7.5', 'Middle shelf 7.5', 'Base shelf 10']);
  assert.equal(depths(bot)[0], 'Shelf 7.5, ' + was);
  // An odd headroom splits without losing any of it.
  two.shelves[0].headroomCm = 5.5;
  k.addShelf(doc, kitchen.id, bot.id, two.id);
  assert.deepEqual(shelves(two).slice(0, 2), ['Shelf 2.75', 'Shelf 2.75']);
  // In an empty setup the new shelf gets the whole inside.
  const one = bot.setups[3];
  one.shelves = [];
  k.addShelf(doc, kitchen.id, bot.id, one.id);
  assert.deepEqual(shelves(one), ['Shelf 26.5']);
  // With no setup named it goes in the oven's first.
  assert.ok(two.shelves.includes(k.addShelf(doc, kitchen.id, bot.id)));
});

test('a shelf moves one place within its setup, keeping its id and headroom, and not past either end', () => {
  const { doc, kitchen, bot } = home(), two = bot.setups[0], [middle, base] = two.shelves;
  assert.deepEqual([-1, 1].map((by) => k.canMoveShelf(doc, kitchen.id, bot.id, middle.id, by)), [false, true]);
  assert.deepEqual([-1, 1].map((by) => k.canMoveShelf(doc, kitchen.id, bot.id, base.id, by)), [true, false]);
  k.moveShelf(doc, kitchen.id, bot.id, middle.id, -1);
  assert.deepEqual(two.shelves, [middle, base], 'expected no move past the top');
  k.moveShelf(doc, kitchen.id, bot.id, middle.id, 1);
  assert.deepEqual(two.shelves, [base, middle]);
  assert.deepEqual(shelves(two), ['Base shelf 10', 'Middle shelf 15']);
  assert.deepEqual(bot.setups.slice(1).map(shelves), [['Upper shelf 5', 'Base shelf 21'], ['Lower shelf 21', 'Base shelf 5.5'], ['Base shelf 26']], 'expected the other setups untouched');
  assert.equal(k.canMoveShelf(doc, kitchen.id, bot.id, 'no-such-shelf', 1), false);
});

test('a new setup starts with the shelves that stay, each with the headroom that keeps it where it is', () => {
  const { doc, kitchen, bot } = home(), ids = bot.setups.flatMap((x) => [x.id, ...x.shelves.map((s) => s.id)]);
  const made = k.addSetup(doc, kitchen.id, bot.id, { stays: [place(bot, 'Base shelf')], name: ' Three thin shelves ', how: ' Both racks in ' });
  assert.equal(bot.setups.at(-1), made);
  assert.deepEqual([made.name, made.how, shelves(made)], ['Three thin shelves', 'Both racks in', ['Base shelf 26.5']]);
  assert.equal(made.shelves[0].crisps, false, 'expected the shelf to crisp as it does in the other setups');
  assert.deepEqual(bot.setups.flatMap((x) => [x.id, ...x.shelves.map((s) => s.id)]).slice(0, ids.length), ids, 'expected every id there before to be unchanged');
  assert.equal(new Set(bot.setups.flatMap((x) => x.shelves.map((s) => s.id))).size, bot.setups.flatMap((x) => x.shelves).length);
  assert.equal(depths(bot).at(-1), 'Base shelf 26.5');
  // Two that stay: the upper at its deepest, then the base the rest of the way down.
  assert.deepEqual(shelves({ shelves: k.shelvesThatStay(bot, [place(bot, 'Base shelf'), place(bot, 'Middle shelf')]) }), ['Middle shelf 15', 'Base shelf 11.5']);
  // None ticked: one shelf as tall as the inside. No name: "Setup 6".
  const bare = k.addSetup(doc, kitchen.id, bot.id);
  assert.deepEqual([bare.name, shelves(bare)], ['Setup 6', ['Shelf 26.5']]);
});

test('the first time an oven gets a second setup, the one already there becomes "Setup 1"', () => {
  const { doc, kitchen } = home(), combi = kitchen.ovens[2], [only] = combi.setups;
  const made = k.addSetup(doc, kitchen.id, combi.id, { stays: [place(combi, 'Base')] });
  assert.deepEqual(combi.setups.map((x) => x.name), ['Setup 1', 'Setup 2']);
  assert.equal(combi.setups[0], only);
  assert.deepEqual(shelves(made), ['Base 21.5']);
  assert.equal(k.addSetup(doc, kitchen.id, 'no-such-oven'), null);
});

// The same tin twice.
const twin = (doc, of, more = {}) => { const x = { ...structuredClone(of), id: of.id + '-twin', ...more }; doc.kit.splice(doc.kit.indexOf(of) + 1, 0, x); return x; };

test('two pieces look like one when they are the same kind with the same name, whatever its capitals, spaces or "(loaded …)"', () => {
  const doc = christmas(), [tin] = doc.kit;
  assert.equal(k.twiceInKit(doc), null, 'expected the example to have no tin twice');
  const other = twin(doc, tin, { name: `  ${tin.name.toUpperCase()} (loaded 3 Dec) `, heightCm: tin.heightCm + 1 });
  assert.deepEqual(k.twiceInKit(doc), [tin, other]);
  assert.equal(k.sameMeasures(tin, other), false);
  other.kind = tin.kind === 'casserole' ? 'roastingTin' : 'casserole';
  assert.equal(k.twiceInKit(doc), null, 'expected another kind of thing to be another thing');
  other.kind = tin.kind;
  other.name = tin.name + ' (2)';
  assert.equal(k.twiceInKit(doc), null, 'expected a number to make it a second one');
});

test('"Make them one" keeps one entry for every plan, with the measurements chosen, and every step that used either uses it', () => {
  const doc = christmas(), plan = planOf(doc, 'calm'), roast = turkeyRoast(plan);
  const P = compute(doc, plan, OFF_DAY);
  applyPicks(plan, P.picks);
  pin(plan, P, roast.id);
  const tin = doc.kit.find((x) => x.id === roast.kitId), other = twin(doc, tin, { name: tin.name + ' (loaded 3 Dec)', heightCm: tin.heightCm + 1, onlyFor: [plan.id] });
  const [oven, shelf] = roast.lastPlacement.split('|');
  roast.kitId = other.id;
  roast.lastPlacement = [oven, shelf, other.id].join('|');
  doc.plans[1].withoutKit = [tin.id, 'something-else'];
  doc.plans[2].withoutKit = [tin.id];
  const count = doc.kit.length;

  const kept = k.makeOne(doc, tin.id, other.id, other.id);
  assert.equal(kept, tin);
  assert.deepEqual([doc.kit.length, doc.kit.includes(other), tin.heightCm, 'onlyFor' in tin], [count - 1, false, other.heightCm, false]);
  assert.deepEqual([roast.kitId, roast.lastPlacement], [tin.id, [oven, shelf, tin.id].join('|')]);
  assert.deepEqual([doc.plans[1].withoutKit, 'withoutKit' in doc.plans[2]], [['something-else'], false]);
  assert.equal(k.twiceInKit(doc), null);
  assert.ok(compute(doc, plan, OFF_DAY).place.get(roast.id), 'expected the pinned turkey to still have its place');
});

test('"Make them one" the other way round keeps the first entry\'s measurements and loses a "(loaded …)" from its name', () => {
  const doc = christmas(), [tin] = doc.kit, was = tin.heightCm, name = tin.name;
  tin.name = name + ' (loaded 3 Dec)';
  const other = twin(doc, tin, { name, heightCm: was + 2 });
  k.makeOne(doc, tin.id, other.id);
  assert.deepEqual([tin.name, tin.heightCm], [name, was]);
  assert.equal(k.makeOne(doc, tin.id, 'gone'), null);
});

test('no example plan breaks when a piece of kit it uses is made one with a twin', () => {
  const problems = (doc) => doc.plans.map((p) => compute(doc, p, OFF_DAY).issues.filter((i) => i.lvl === 'bad').length);
  const before = problems(christmas());
  for (const [i] of christmas().kit.entries()) {
    const doc = christmas(), piece = doc.kit[i], other = twin(doc, piece);
    // Half the steps that used the piece use its twin, as two loads of one menu leave them.
    let n = 0;
    for (const plan of doc.plans) for (const item of plan.items) for (const part of item.parts) for (const step of part.steps) if (step.kitId === piece.id && n++ % 2) step.kitId = other.id;
    k.makeOne(doc, piece.id, other.id);
    assert.deepEqual(problems(doc), before, `expected no new problem after making ${piece.name} one`);
  }
});

test('"They\'re two" gives the second a name of its own, the first free number', () => {
  const doc = christmas(), [tin] = doc.kit, other = twin(doc, tin, { name: tin.name + ' (loaded 3 Dec)' });
  k.theyAreTwo(doc, tin.id, other.id);
  assert.equal(other.name, `${tin.name} (2)`);
  assert.equal(k.twiceInKit(doc), null);
  const third = twin(doc, tin);
  k.theyAreTwo(doc, tin.id, third.id);
  assert.equal(third.name, `${tin.name} (3)`);
});
